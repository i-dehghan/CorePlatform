import {
  ConflictException,
  GoneException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import type { z } from "zod";
import { Database, type Actor } from "../../../packages/runtime/src/index.js";
import {
  decodeFile,
  MAX_FILE_BYTES,
  MAX_TENANT_BYTES,
  MAX_TENANT_FILES,
  uploadSchema,
} from "./validation.js";

const actorId = (actor: Actor) =>
  actor.kind === "user" ? actor.subject! : actor.clientId;
const digest = (data: Buffer | string) =>
  createHash("sha256").update(data).digest("hex");
const metadataColumns = "id,filename,content_type,byte_size,sha256,created_at";
const metadata = (row: Record<string, any>) => ({
  id: row.id as string,
  filename: row.filename as string,
  contentType: row.content_type as string,
  size: Number(row.byte_size),
  sha256: row.sha256 as string,
  createdAt: new Date(row.created_at).toISOString(),
});
const delivery = (row: Record<string, any>) => ({
  filename: String(row.filename),
  bytes: Buffer.from(row.content),
});

@Injectable()
export class FilesService {
  constructor(private readonly db: Database) {}
  async upload(actor: Actor, input: z.infer<typeof uploadSchema>) {
    const bytes = decodeFile(input);
    const sha = digest(bytes);
    return this.db.tx(async (q) => {
      await q.query(
        "INSERT INTO files_usage(organization_id) VALUES ($1) ON CONFLICT DO NOTHING",
        [actor.organizationId],
      );
      // Serialize changes to usage for a tenant. This also serializes retries
      // and ensures the quota check and content insert commit together.
      const [usage] = await q.query(
        "SELECT bytes,file_count FROM files_usage WHERE organization_id=$1 FOR UPDATE",
        [actor.organizationId],
      );
      const [existing] = await q.query(
        `SELECT ${metadataColumns},deleted_at FROM files_objects WHERE organization_id=$1
            AND creator_kind=$2 AND creator_id=$3 AND idempotency_key=$4`,
        [
          actor.organizationId,
          actor.kind,
          actorId(actor),
          input.idempotencyKey,
        ],
      );
      if (existing) {
        if (
          existing.sha256 !== sha ||
          existing.filename !== input.filename ||
          existing.content_type !== input.contentType ||
          Number(existing.byte_size) !== bytes.length
        ) {
          throw new ConflictException(
            "Idempotency key already used for a different file",
          );
        }
        if (existing.deleted_at) throw new GoneException("File was deleted");
        return metadata(existing);
      }
      if (
        Number(usage.bytes) + bytes.length > MAX_TENANT_BYTES ||
        Number(usage.file_count) >= MAX_TENANT_FILES
      ) {
        throw new ConflictException("Tenant storage quota exceeded");
      }
      const [row] = await q.query(
        `INSERT INTO files_objects(id,organization_id,creator_kind,creator_id,idempotency_key,filename,
             content_type,byte_size,sha256,content)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING ${metadataColumns}`,
        [
          randomUUID(),
          actor.organizationId,
          actor.kind,
          actorId(actor),
          input.idempotencyKey,
          input.filename,
          input.contentType,
          bytes.length,
          sha,
          bytes,
        ],
      );
      await q.query(
        "UPDATE files_usage SET bytes=bytes+$2,file_count=file_count+1 WHERE organization_id=$1",
        [actor.organizationId, bytes.length],
      );
      return metadata(row);
    });
  }

  async list(actor: Actor, limit: number, offset: number) {
    const rows = await this.db.query(
      `SELECT ${metadataColumns} FROM files_objects WHERE organization_id=$1 AND deleted_at IS NULL
        ORDER BY created_at DESC,id LIMIT $2 OFFSET $3`,
      [actor.organizationId, limit, offset],
    );
    return { items: rows.map(metadata), limit, offset };
  }

  async quota(actor: Actor) {
    const [row] = await this.db.query(
      "SELECT bytes,file_count FROM files_usage WHERE organization_id=$1",
      [actor.organizationId],
    );
    return {
      usedBytes: Number(row?.bytes ?? 0),
      fileCount: Number(row?.file_count ?? 0),
      maxBytes: MAX_TENANT_BYTES,
      maxFiles: MAX_TENANT_FILES,
      maxFileBytes: MAX_FILE_BYTES,
    };
  }

  async info(actor: Actor, id: string) {
    const [row] = await this.db.query(
      `SELECT ${metadataColumns} FROM files_objects WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL`,
      [actor.organizationId, id],
    );
    if (!row) throw new NotFoundException("File not found");
    return metadata(row);
  }

  async content(actor: Actor, id: string) {
    const [row] = await this.db.query(
      "SELECT filename,content FROM files_objects WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL",
      [actor.organizationId, id],
    );
    if (!row) throw new NotFoundException("File not found");
    return delivery(row);
  }

  async remove(actor: Actor, id: string) {
    return this.db.tx(async (q) => {
      await q.query(
        "SELECT organization_id FROM files_usage WHERE organization_id=$1 FOR UPDATE",
        [actor.organizationId],
      );
      const [removed] = await q.query(
        "UPDATE files_objects SET content=NULL,deleted_at=now() WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL RETURNING byte_size",
        [actor.organizationId, id],
      );
      if (!removed) throw new NotFoundException("File not found");
      await q.query(
        "DELETE FROM files_grants WHERE organization_id=$1 AND file_id=$2",
        [actor.organizationId, id],
      );
      await q.query(
        "UPDATE files_usage SET bytes=bytes-$2,file_count=file_count-1 WHERE organization_id=$1",
        [actor.organizationId, Number(removed.byte_size)],
      );
    });
  }

  async grant(actor: Actor, id: string, expiresIn: number) {
    return this.db.tx(async (q) => {
      const [row] = await q.query(
        "SELECT id FROM files_objects WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL FOR UPDATE",
        [actor.organizationId, id],
      );
      if (!row) throw new NotFoundException("File not found");
      // Keep short-lived grants bounded per file to prevent unbounded storage.
      await q.query(
        "DELETE FROM files_grants WHERE organization_id=$1 AND file_id=$2 AND expires_at <= clock_timestamp()",
        [actor.organizationId, id],
      );
      const [count] = await q.query(
        "SELECT count(*) AS total FROM files_grants WHERE organization_id=$1 AND file_id=$2",
        [actor.organizationId, id],
      );
      if (Number(count.total) >= 32)
        throw new ConflictException("File grant limit exceeded");
      const token = randomBytes(32).toString("base64url");
      const [grant] = await q.query(
        `INSERT INTO files_grants(token_digest,organization_id,file_id,issuer_id,expires_at)
           VALUES ($1,$2,$3,$4,clock_timestamp()+($5::integer * interval '1 second')) RETURNING expires_at`,
        [digest(token), actor.organizationId, id, actorId(actor), expiresIn],
      );
      // The plaintext grant is returned only here, never persisted.
      return {
        fileId: id,
        token,
        expiresAt: new Date(grant.expires_at).toISOString(),
      };
    });
  }

  async redeem(actor: Actor, id: string, token: string) {
    return this.db.tx(async (q) => {
      // The scoped file lock orders this operation consistently with deletion
      // and creation; the conditional update prevents parallel double redemption.
      const [row] = await q.query(
        "SELECT filename,content FROM files_objects WHERE organization_id=$1 AND id=$2 AND deleted_at IS NULL FOR SHARE",
        [actor.organizationId, id],
      );
      if (!row) throw new NotFoundException("File or grant not found");
      const [consumed] = await q.query(
        `UPDATE files_grants SET redeemed_at=clock_timestamp()
          WHERE token_digest=$1 AND organization_id=$2 AND file_id=$3
          AND redeemed_at IS NULL AND expires_at > clock_timestamp() RETURNING file_id`,
        [digest(token), actor.organizationId, id],
      );
      if (!consumed) throw new NotFoundException("File or grant not found");
      return delivery(row);
    });
  }
}
