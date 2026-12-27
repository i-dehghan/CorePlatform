import {
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  Injectable,
  Module,
  NotFoundException,
  Param,
  Post,
  Query,
} from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  Database,
  Permission,
  Principal,
  parse,
  type Actor,
} from "../../../packages/runtime/src/index.js";
const actorKey = (actor: Actor) =>
  actor.kind === "user"
    ? `user:${actor.resource}:${actor.subject}`
    : `machine:${actor.clientId}`;

// Amounts are decimal strings denoting integer minor units, never floats.
const amount = z.string().regex(/^[1-9][0-9]{0,14}$/);
const currency = z.enum(["IRR", "USD", "EUR"]);
const key = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);
const createInput = z
  .object({ idempotencyKey: key, amount, currency, reference: key })
  .strict();
const settleInput = z
  .object({ idempotencyKey: key, outcome: z.enum(["succeeded", "failed"]) })
  .strict();
const pageInput = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    after: z.uuid().optional(),
  })
  .strict();
const intentId = z.uuid();

type PaymentIntent = {
  id: string;
  organization_id: string;
  idempotency_key: string;
  amount: string | bigint;
  currency: string;
  reference: string;
  creator: string;
  created_at: Date;
  settlement_id?: string | null;
  outcome?: string | null;
  settled_at?: Date | null;
};
const intentView = (row: PaymentIntent) => ({
  id: row.id,
  mode: "sandbox",
  provider: "sandbox",
  amount: String(row.amount),
  currency: row.currency,
  reference: row.reference,
  status: row.outcome ?? "pending",
  createdAt: row.created_at,
  settlementId: row.settlement_id ?? null,
  settledAt: row.settled_at ?? null,
});
const selectIntent = `SELECT i.*, s.id AS settlement_id, s.outcome, s.created_at AS settled_at
  FROM payment_intents i LEFT JOIN payment_settlements s ON s.organization_id=i.organization_id AND s.intent_id=i.id`;

@Injectable()
class PaymentService {
  constructor(private readonly db: Database) {}

  async create(actor: Actor, input: z.infer<typeof createInput>) {
    return this.db.tx(async (q) => {
      const id = randomUUID();
      const inserted = await q.query<PaymentIntent>(
        `INSERT INTO payment_intents (id, organization_id, idempotency_key, amount, currency, reference, creator)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING *`,
        [
          id,
          actor.organizationId,
          input.idempotencyKey,
          input.amount,
          input.currency,
          input.reference,
          actorKey(actor),
        ],
      );
      if (inserted.length) return intentView(inserted[0]);
      // A retry is only valid for an identical request by the same client.
      const [old] = await q.query<PaymentIntent>(
        `${selectIntent} WHERE i.organization_id=$1 AND i.idempotency_key=$2`,
        [actor.organizationId, input.idempotencyKey],
      );
      if (
        !old ||
        String(old.amount) !== input.amount ||
        old.currency !== input.currency ||
        old.reference !== input.reference ||
        old.creator !== actorKey(actor)
      ) {
        throw new ConflictException(
          "Idempotency key already used for a different request",
        );
      }
      return intentView(old);
    });
  }

  async settle(actor: Actor, id: string, input: z.infer<typeof settleInput>) {
    // Sandbox cannot accidentally be enabled in a production process.
    if (
      process.env.NODE_ENV === "production" &&
      process.env.PAYMENT_SANDBOX_ENABLED !== "true"
    ) {
      throw new ForbiddenException("Sandbox settlement disabled");
    }
    return this.db.tx(async (q) => {
      const [intent] = await q.query<PaymentIntent>(
        "SELECT * FROM payment_intents WHERE organization_id=$1 AND id=$2 FOR UPDATE",
        [actor.organizationId, id],
      );
      if (!intent) throw new NotFoundException("Payment intent not found");
      const [existing] = await q.query<{
        id: string;
        outcome: string;
        idempotency_key: string;
        actor: string;
        created_at: Date;
      }>(
        "SELECT * FROM payment_settlements WHERE organization_id=$1 AND intent_id=$2",
        [actor.organizationId, id],
      );
      if (existing) {
        if (
          existing.idempotency_key !== input.idempotencyKey ||
          existing.outcome !== input.outcome ||
          existing.actor !== actorKey(actor)
        ) {
          throw new ConflictException("Payment intent already settled");
        }
        return intentView({
          ...intent,
          outcome: existing.outcome,
          settlement_id: existing.id,
          settled_at: existing.created_at,
        });
      }
      const [settlement] = await q.query<{
        id: string;
        outcome: string;
        created_at: Date;
      }>(
        `INSERT INTO payment_settlements
        (id,organization_id,intent_id,idempotency_key,outcome,actor) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING id,outcome,created_at`,
        [
          randomUUID(),
          actor.organizationId,
          id,
          input.idempotencyKey,
          input.outcome,
          actorKey(actor),
        ],
      );
      if (!settlement)
        throw new ConflictException("Settlement key already used");
      return intentView({
        ...intent,
        outcome: settlement.outcome,
        settlement_id: settlement.id,
        settled_at: settlement.created_at,
      });
    });
  }

  async get(actor: Actor, id: string) {
    const [row] = await this.db.query<PaymentIntent>(
      `${selectIntent} WHERE i.organization_id=$1 AND i.id=$2`,
      [actor.organizationId, id],
    );
    if (!row) throw new NotFoundException("Payment intent not found");
    return intentView(row);
  }

  async list(actor: Actor, page: z.infer<typeof pageInput>) {
    const rows = await this.db.query<PaymentIntent>(
      `${selectIntent} WHERE i.organization_id=$1 AND ($2::uuid IS NULL OR i.id>$2::uuid) ORDER BY i.id LIMIT $3`,
      [actor.organizationId, page.after ?? null, page.limit + 1],
    );
    return {
      items: rows.slice(0, page.limit).map(intentView),
      nextCursor: rows.length > page.limit ? rows[page.limit - 1].id : null,
    };
  }
}

@Controller("api/v1/payment")
class PaymentController {
  constructor(private readonly payments: PaymentService) {}
  @Post("intents")
  @Permission("payment.write")
  create(@Principal() actor: Actor, @Body() body: unknown) {
    return this.payments.create(actor, parse(createInput, body));
  }
  @Get("intents")
  @Permission("payment.read")
  list(@Principal() actor: Actor, @Query() query: unknown) {
    return this.payments.list(actor, parse(pageInput, query));
  }
  @Get("intents/:id")
  @Permission("payment.read")
  get(@Principal() actor: Actor, @Param("id") id: string) {
    return this.payments.get(actor, parse(intentId, id));
  }
  @Post("intents/:id/sandbox-settlement")
  @Permission("payment.sandbox.settle")
  settle(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.payments.settle(
      actor,
      parse(intentId, id),
      parse(settleInput, body),
    );
  }
}

@Module({ controllers: [PaymentController], providers: [PaymentService] })
class PaymentModule {}
export const service = {
  name: "payment",
  module: PaymentModule,
  schema: `
CREATE TABLE IF NOT EXISTS payment_intents (
  id uuid PRIMARY KEY, organization_id text NOT NULL, idempotency_key text NOT NULL,
  amount bigint NOT NULL CHECK(amount > 0 AND amount <= 999999999999999),
  currency text NOT NULL CHECK(currency IN ('IRR','USD','EUR')), reference text NOT NULL, creator text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,idempotency_key), UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS payment_intents_org_idx ON payment_intents(organization_id,id);
CREATE TABLE IF NOT EXISTS payment_settlements (
  id uuid PRIMARY KEY, organization_id text NOT NULL, intent_id uuid NOT NULL, idempotency_key text NOT NULL,
  outcome text NOT NULL CHECK(outcome IN ('succeeded','failed')), actor text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(organization_id,intent_id), UNIQUE(organization_id,idempotency_key),
  FOREIGN KEY(organization_id,intent_id) REFERENCES payment_intents(organization_id,id)
);
`,
};
