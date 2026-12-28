import { z } from "zod";

export const applicationSlug = z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
const canonicalUuid = z.uuid().refine((value) => value === value.toLowerCase());

/** Product-scoped schedule key; opaque legacy references do not imply licensing. */
export function parseBuyerRef(value: string) {
  const parts = value.split(":");
  if (parts.length !== 3 || parts[0] !== "buyer") return null;
  const org = canonicalUuid.safeParse(parts[1]);
  const app = applicationSlug.safeParse(parts[2]);
  if (!org.success || !app.success) return null;
  return { organizationId: org.data, applicationId: app.data };
}

export const fulfillmentCommand = z.object({
  subscriptionId: z.uuid(),
  billingPlanId: z.uuid(),
  customerRef: z.string().max(128).refine((value) => parseBuyerRef(value) !== null),
  startsAt: z.iso.datetime({ precision: 3 }),
  endsAt: z.iso.datetime({ precision: 3 }),
  amount: z.literal("0"),
  currency: z.enum(["IRR", "USD", "EUR"]),
}).strict().refine((value) => {
  const start = Date.parse(value.startsAt), end = Date.parse(value.endsAt);
  return Number.isFinite(start) && Number.isFinite(end) && end > start;
});
export type FulfillmentCommand = z.infer<typeof fulfillmentCommand>;
