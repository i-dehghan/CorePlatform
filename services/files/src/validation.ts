import { BadRequestException } from "@nestjs/common";
import { z } from "zod";

export const MAX_FILE_BYTES = 256 * 1024;
export const MAX_TENANT_BYTES = 2 * 1024 * 1024;
export const MAX_TENANT_FILES = 32;
export const contentTypes = [
  "application/octet-stream",
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "text/plain",
] as const;

export const uploadSchema = z
  .object({
    filename: z
      .string()
      .min(1)
      .max(128)
      .refine(
        (s) =>
          s.trim() === s &&
          s.normalize("NFC") === s &&
          Buffer.from(s).toString("utf8") === s &&
          !/[\p{Cc}\p{Cf}\/\\]/u.test(s) &&
          s !== "." &&
          s !== "..",
        "Use a safe, normalized filename without control characters or path separators",
      ),
    contentType: z.enum(contentTypes),
    base64: z
      .string()
      .min(4)
      .max(Math.ceil(MAX_FILE_BYTES / 3) * 4),
    idempotencyKey: z.string().regex(/^[A-Za-z0-9._~-]{1,100}$/),
  })
  .strict();

export const listSchema = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
  })
  .strict();

export const fileIdSchema = z.string().uuid();
export const grantSchema = z
  .object({ expiresIn: z.number().int().min(1).max(600).default(120) })
  .strict();
export const redeemSchema = z
  .object({ token: z.string().regex(/^[A-Za-z0-9_-]{43}$/) })
  .strict();

export function decodeFile(input: z.infer<typeof uploadSchema>): Buffer {
  const b64 = input.base64;
  if (b64.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(b64)) {
    throw new BadRequestException("Invalid base64 encoding");
  }
  const bytes = Buffer.from(b64, "base64");
  if (
    bytes.length === 0 ||
    bytes.length > MAX_FILE_BYTES ||
    bytes.toString("base64") !== b64
  ) {
    throw new BadRequestException("Invalid base64 encoding or file size");
  }
  // These are lightweight declared-type checks, not malware detection. Every
  // download is served as an attachment, never inline or executable content.
  const startsWith = (hex: string) =>
    bytes.subarray(0, hex.length / 2).equals(Buffer.from(hex, "hex"));
  let valid = false;
  switch (input.contentType) {
    case "application/octet-stream":
      valid = true;
      break;
    case "application/pdf":
      valid = bytes.subarray(0, 5).equals(Buffer.from("%PDF-"));
      break;
    case "image/png":
      valid = startsWith("89504e470d0a1a0a");
      break;
    case "image/jpeg":
      valid = startsWith("ffd8ff");
      break;
    case "image/webp":
      valid =
        bytes.length >= 12 &&
        bytes.subarray(0, 4).equals(Buffer.from("RIFF")) &&
        bytes.subarray(8, 12).equals(Buffer.from("WEBP"));
      break;
    case "text/plain":
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
        valid = !text.includes("\0");
      } catch {
        valid = false;
      }
      break;
  }
  if (!valid)
    throw new BadRequestException(
      "File signature does not match declared content type",
    );
  return bytes;
}
