import {
  Body,
  BadRequestException,
  ConflictException,
  Controller,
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
import { parseBuyerRef } from "./domain/fulfillment.js";
const actorKey = (actor: Actor) =>
  actor.kind === "user"
    ? `user:${actor.resource}:${actor.subject}`
    : `machine:${actor.clientId}`;

const currency = z.enum(["IRR", "USD", "EUR"]);
const money = z.string().regex(/^(0|[1-9][0-9]{0,14})$/);
const quantity = z.string().regex(/^[1-9][0-9]{0,14}$/);
const key = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9._:-]+$/);
const metric = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_.-]*$/)
  .refine((v) => !["constructor", "prototype", "__proto__"].includes(v));
const quotas = z
  .record(metric, money)
  .refine(
    (v) => Object.keys(v).length > 0 && Object.keys(v).length <= 16,
    "One to sixteen quotas are required",
  );
const code = z
  .string()
  .min(1)
  .max(64)
  .regex(/^[a-z][a-z0-9_-]*$/);
const planInput = z
  .object({
    code,
    version: z.number().int().min(1).max(100000),
    name: z.string().trim().min(1).max(120),
    price: money,
    currency,
    periodDays: z.number().int().min(1).max(366),
    quotas,
  })
  .strict();
const subscriptionInput = z
  .object({
    idempotencyKey: key,
    customerRef: key,
    planId: z.uuid(),
    startsAt: z.iso.datetime().refine((v) => {
      const t = Date.parse(v);
      return (
        Number.isFinite(t) &&
        t >= Date.UTC(2020, 0, 1) &&
        t < Date.UTC(2100, 0, 1)
      );
    }),
  })
  .strict();
const usageInput = z.object({ idempotencyKey: key, metric, quantity }).strict();
const pageInput = z
  .object({
    limit: z.coerce.number().int().min(1).max(100).default(25),
    after: z.uuid().optional(),
  })
  .strict();

function canonical(value: Record<string, string>) {
  return JSON.stringify(
    Object.fromEntries(
      Object.entries(value).sort(([a], [b]) => a.localeCompare(b)),
    ),
  );
}
type Plan = {
  id: string;
  organization_id: string;
  code: string;
  version: number;
  name: string;
  price: string | bigint;
  currency: string;
  period_days: number;
  quotas: Record<string, string>;
  creator: string;
  created_at: Date;
};
type Subscription = {
  id: string;
  organization_id: string;
  idempotency_key: string;
  customer_ref: string;
  plan_id: string;
  starts_at: Date;
  ends_at: Date;
  price: string | bigint;
  currency: string;
  quotas: Record<string, string>;
  creator: string;
  created_at: Date;
};
type Invoice = {
  id: string;
  subscription_id: string;
  customer_ref: string;
  amount: string | bigint;
  currency: string;
  issued_at: Date;
};
type Usage = {
  id: string;
  subscription_id: string;
  metric: string;
  quantity: string | bigint;
  idempotency_key: string;
  actor: string;
  created_at: Date;
};
const planView = (p: Plan) => ({
  id: p.id,
  code: p.code,
  version: p.version,
  name: p.name,
  price: String(p.price),
  currency: p.currency,
  periodDays: p.period_days,
  quotas: p.quotas,
  createdAt: p.created_at,
});
const subscriptionView = (s: Subscription) => ({
  id: s.id,
  customerRef: s.customer_ref,
  planId: s.plan_id,
  startsAt: s.starts_at,
  endsAt: s.ends_at,
  price: String(s.price),
  currency: s.currency,
  quotas: s.quotas,
  entitlement: BigInt(s.price) === 0n ? "free" : "payment_pending",
  createdAt: s.created_at,
});
const invoiceView = (i: Invoice) => ({
  id: i.id,
  subscriptionId: i.subscription_id,
  customerRef: i.customer_ref,
  amount: String(i.amount),
  currency: i.currency,
  status: "issued",
  paymentVerified: false,
  issuedAt: i.issued_at,
});
const usageView = (u: Usage) => ({
  id: u.id,
  subscriptionId: u.subscription_id,
  metric: u.metric,
  quantity: String(u.quantity),
  createdAt: u.created_at,
});

@Injectable()
class BillingService {
  constructor(private readonly db: Database) {}

  async createPlan(actor: Actor, input: z.infer<typeof planInput>) {
    return this.db.tx(async (q) => {
      const [created] = await q.query<Plan>(
        `INSERT INTO billing_plans (id,organization_id,code,version,name,price,currency,period_days,quotas,creator)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10) ON CONFLICT (organization_id,code,version) DO NOTHING RETURNING *`,
        [
          randomUUID(),
          actor.organizationId,
          input.code,
          input.version,
          input.name,
          input.price,
          input.currency,
          input.periodDays,
          canonical(input.quotas),
          actorKey(actor),
        ],
      );
      if (created) return planView(created);
      const [existing] = await q.query<Plan>(
        "SELECT * FROM billing_plans WHERE organization_id=$1 AND code=$2 AND version=$3",
        [actor.organizationId, input.code, input.version],
      );
      if (
        !existing ||
        existing.name !== input.name ||
        String(existing.price) !== input.price ||
        existing.currency !== input.currency ||
        existing.period_days !== input.periodDays ||
        canonical(existing.quotas) !== canonical(input.quotas) ||
        existing.creator !== actorKey(actor)
      ) {
        throw new ConflictException(
          "Plan revision already exists with different content",
        );
      }
      return planView(existing);
    });
  }

  async subscribe(actor: Actor, input: z.infer<typeof subscriptionInput>) {
    return this.db.tx(async (q) => {
      // A persistent lock row serializes all schedule allocations for this customer.
      // No advisory-lock hash collisions or PGlite-only concurrency assumptions.
      await q.query(
        "INSERT INTO billing_accounts (organization_id,customer_ref) VALUES ($1,$2) ON CONFLICT DO NOTHING",
        [actor.organizationId, input.customerRef],
      );
      await q.query(
        "SELECT customer_ref FROM billing_accounts WHERE organization_id=$1 AND customer_ref=$2 FOR UPDATE",
        [actor.organizationId, input.customerRef],
      );
      const [existing] = await q.query<Subscription>(
        "SELECT * FROM billing_subscriptions WHERE organization_id=$1 AND idempotency_key=$2",
        [actor.organizationId, input.idempotencyKey],
      );
      if (existing) {
        if (
          existing.customer_ref !== input.customerRef ||
          existing.plan_id !== input.planId ||
          +new Date(existing.starts_at) !== Date.parse(input.startsAt) ||
          existing.creator !== actorKey(actor)
        ) {
          throw new ConflictException(
            "Idempotency key already used for a different request",
          );
        }
        const [invoice] = await q.query<Invoice>(
          "SELECT * FROM billing_invoices WHERE organization_id=$1 AND subscription_id=$2",
          [actor.organizationId, existing.id],
        );
        return {
          subscription: subscriptionView(existing),
          invoice: invoiceView(invoice),
        };
      }
      // Preserve idempotent replay of any pre-upgrade opaque reference;
      // reserve buyer: only for new subscriptions under the explicit protocol.
      if (
        input.customerRef.toLowerCase().startsWith("buyer:") &&
        !parseBuyerRef(input.customerRef)
      )
        throw new BadRequestException("Invalid product-scoped buyer reference");
      const [plan] = await q.query<Plan>(
        "SELECT * FROM billing_plans WHERE organization_id=$1 AND id=$2",
        [actor.organizationId, input.planId],
      );
      if (!plan) throw new NotFoundException("Plan revision not found");
      const start = new Date(input.startsAt),
        end = new Date(+start + plan.period_days * 86400000);
      const overlap = await q.query(
        "SELECT id FROM billing_subscriptions WHERE organization_id=$1 AND customer_ref=$2 AND starts_at < $3 AND ends_at > $4 LIMIT 1",
        [
          actor.organizationId,
          input.customerRef,
          end.toISOString(),
          start.toISOString(),
        ],
      );
      if (overlap.length)
        throw new ConflictException("Subscription periods cannot overlap");
      const [sub] = await q.query<Subscription>(
        `INSERT INTO billing_subscriptions (id,organization_id,idempotency_key,customer_ref,plan_id,starts_at,ends_at,price,currency,quotas,creator)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10::jsonb,$11) ON CONFLICT (organization_id,idempotency_key) DO NOTHING RETURNING *`,
        [
          randomUUID(),
          actor.organizationId,
          input.idempotencyKey,
          input.customerRef,
          plan.id,
          start.toISOString(),
          end.toISOString(),
          String(plan.price),
          plan.currency,
          canonical(plan.quotas),
          actorKey(actor),
        ],
      );
      if (!sub) throw new ConflictException("Idempotency key already used");
      const [invoice] = await q.query<Invoice>(
        `INSERT INTO billing_invoices (id,organization_id,subscription_id,customer_ref,amount,currency)
        VALUES ($1,$2,$3,$4,$5,$6) RETURNING *`,
        [
          randomUUID(),
          actor.organizationId,
          sub.id,
          input.customerRef,
          String(plan.price),
          plan.currency,
        ],
      );
      // Opt in using an explicit product-scoped account. No historical backfill,
      // and a payable subscription never enters the fulfillment path.
      // Insert alongside both immutable financial snapshots in this transaction.
      if (
        parseBuyerRef(sub.customer_ref) &&
        BigInt(plan.price) === 0n &&
        BigInt(sub.price) === 0n &&
        BigInt(invoice.amount) === 0n
      )
        await q.query(
          "INSERT INTO billing_fulfillment_outbox(organization_id,subscription_id) VALUES($1,$2)",
          [actor.organizationId, sub.id],
        );
      return {
        subscription: subscriptionView(sub),
        invoice: invoiceView(invoice),
      };
    });
  }

  async consume(actor: Actor, id: string, input: z.infer<typeof usageInput>) {
    return this.db.tx(async (q) => {
      const [sub] = await q.query<Subscription & { active_now: boolean }>(
        "SELECT *, (starts_at<=now() AND now()<ends_at) AS active_now FROM billing_subscriptions WHERE organization_id=$1 AND id=$2 FOR UPDATE",
        [actor.organizationId, id],
      );
      if (!sub) throw new NotFoundException("Subscription not found");
      const [existing] = await q.query<Usage>(
        "SELECT * FROM billing_usage WHERE organization_id=$1 AND idempotency_key=$2",
        [actor.organizationId, input.idempotencyKey],
      );
      if (existing) {
        if (
          existing.subscription_id !== id ||
          existing.metric !== input.metric ||
          String(existing.quantity) !== input.quantity ||
          existing.actor !== actorKey(actor)
        )
          throw new ConflictException(
            "Usage key already used for a different request",
          );
        return usageView(existing);
      }
      if (!sub.active_now)
        throw new ConflictException("Subscription period is not active");
      if (BigInt(sub.price) !== 0n)
        throw new ConflictException(
          "Verified payment required for paid subscription usage",
        );
      if (!Object.hasOwn(sub.quotas, input.metric))
        throw new ConflictException("Metric is not included in this plan");
      const [total] = await q.query<{ total: string }>(
        "SELECT COALESCE(sum(quantity),0)::text AS total FROM billing_usage WHERE organization_id=$1 AND subscription_id=$2 AND metric=$3",
        [actor.organizationId, id, input.metric],
      );
      if (
        BigInt(total.total) + BigInt(input.quantity) >
        BigInt(sub.quotas[input.metric])
      )
        throw new ConflictException("Quota exhausted");
      const [entry] = await q.query<Usage>(
        `INSERT INTO billing_usage (id,organization_id,subscription_id,idempotency_key,metric,quantity,actor)
        VALUES ($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(organization_id,idempotency_key) DO NOTHING RETURNING *`,
        [
          randomUUID(),
          actor.organizationId,
          id,
          input.idempotencyKey,
          input.metric,
          input.quantity,
          actorKey(actor),
        ],
      );
      if (!entry) throw new ConflictException("Usage key already used");
      return usageView(entry);
    });
  }

  async usage(actor: Actor, id: string) {
    const [sub] = await this.db.query<Subscription>(
      "SELECT * FROM billing_subscriptions WHERE organization_id=$1 AND id=$2",
      [actor.organizationId, id],
    );
    if (!sub) throw new NotFoundException("Subscription not found");
    const totals = await this.db.query<{ metric: string; total: string }>(
      "SELECT metric,sum(quantity)::text AS total FROM billing_usage WHERE organization_id=$1 AND subscription_id=$2 GROUP BY metric",
      [actor.organizationId, id],
    );
    const used = new Map(totals.map((t) => [t.metric, BigInt(t.total)]));
    return {
      subscriptionId: id,
      items: Object.entries(sub.quotas).map(([m, q]) => ({
        metric: m,
        quota: q,
        used: String(used.get(m) ?? 0n),
        remaining: String(BigInt(q) - (used.get(m) ?? 0n)),
      })),
    };
  }

  async getFulfillment(actor: Actor, id: string) {
    const [row] = await this.db.query<{
      price: string | bigint;
      state: string | null;
      attempts: number | null;
      entitlement_id: string | null;
      delivered_at: Date | null;
      last_error: string | null;
    }>(
      `SELECT s.price,o.state,o.attempts,o.entitlement_id,o.delivered_at,o.last_error
      FROM billing_subscriptions s LEFT JOIN billing_fulfillment_outbox o
        ON o.organization_id=s.organization_id AND o.subscription_id=s.id
      WHERE s.organization_id=$1 AND s.id=$2`,
      [actor.organizationId, id],
    );
    if (!row) throw new NotFoundException("Subscription not found");
    return {
      subscriptionId: id,
      state:
        BigInt(row.price) !== 0n ? "payment_pending" : row.state ?? "not_requested",
      attempts: row.attempts ?? 0,
      entitlementId: row.entitlement_id,
      deliveredAt: row.delivered_at,
      lastError: row.last_error,
    };
  }
  async getSubscription(actor: Actor, id: string) {
    const [sub] = await this.db.query<Subscription>(
      "SELECT * FROM billing_subscriptions WHERE organization_id=$1 AND id=$2",
      [actor.organizationId, id],
    );
    if (!sub) throw new NotFoundException("Subscription not found");
    return subscriptionView(sub);
  }
  async getPlan(actor: Actor, id: string) {
    const [plan] = await this.db.query<Plan>(
      "SELECT * FROM billing_plans WHERE organization_id=$1 AND id=$2",
      [actor.organizationId, id],
    );
    if (!plan) throw new NotFoundException("Plan not found");
    return planView(plan);
  }
  async getInvoice(actor: Actor, id: string) {
    const [invoice] = await this.db.query<Invoice>(
      "SELECT * FROM billing_invoices WHERE organization_id=$1 AND id=$2",
      [actor.organizationId, id],
    );
    if (!invoice) throw new NotFoundException("Invoice not found");
    return invoiceView(invoice);
  }
  async list<T extends { id: string }>(
    actor: Actor,
    page: z.infer<typeof pageInput>,
    kind: "plans" | "subscriptions" | "invoices",
    view: (v: T) => unknown,
  ) {
    // Table names are fixed by controller routes, never supplied by a caller.
    const table = {
      plans: "billing_plans",
      subscriptions: "billing_subscriptions",
      invoices: "billing_invoices",
    }[kind];
    const rows = await this.db.query<T>(
      `SELECT * FROM ${table} WHERE organization_id=$1 AND ($2::uuid IS NULL OR id>$2::uuid) ORDER BY id LIMIT $3`,
      [actor.organizationId, page.after ?? null, page.limit + 1],
    );
    return {
      items: rows.slice(0, page.limit).map(view),
      nextCursor: rows.length > page.limit ? rows[page.limit - 1].id : null,
    };
  }
}

@Controller("api/v1/billing")
class BillingController {
  constructor(private readonly billing: BillingService) {}
  @Post("plans")
  @Permission("billing.write")
  createPlan(@Principal() actor: Actor, @Body() body: unknown) {
    return this.billing.createPlan(actor, parse(planInput, body));
  }
  @Get("plans")
  @Permission("billing.read")
  listPlans(@Principal() actor: Actor, @Query() query: unknown) {
    return this.billing.list(actor, parse(pageInput, query), "plans", planView);
  }
  @Get("plans/:id")
  @Permission("billing.read")
  getPlan(@Principal() actor: Actor, @Param("id") id: string) {
    return this.billing.getPlan(actor, parse(z.uuid(), id));
  }
  @Post("subscriptions")
  @Permission("billing.write")
  subscribe(@Principal() actor: Actor, @Body() body: unknown) {
    return this.billing.subscribe(actor, parse(subscriptionInput, body));
  }
  @Get("subscriptions")
  @Permission("billing.read")
  listSubscriptions(@Principal() actor: Actor, @Query() query: unknown) {
    return this.billing.list(
      actor,
      parse(pageInput, query),
      "subscriptions",
      subscriptionView,
    );
  }
  @Get("subscriptions/:id")
  @Permission("billing.read")
  getSubscription(@Principal() actor: Actor, @Param("id") id: string) {
    return this.billing.getSubscription(actor, parse(z.uuid(), id));
  }
  @Get("subscriptions/:id/fulfillment")
  @Permission("billing.read")
  getFulfillment(@Principal() actor: Actor, @Param("id") id: string) {
    return this.billing.getFulfillment(actor, parse(z.uuid(), id));
  }
  @Post("subscriptions/:id/usage")
  @Permission("billing.usage.write")
  consume(
    @Principal() actor: Actor,
    @Param("id") id: string,
    @Body() body: unknown,
  ) {
    return this.billing.consume(
      actor,
      parse(z.uuid(), id),
      parse(usageInput, body),
    );
  }
  @Get("subscriptions/:id/usage")
  @Permission("billing.read")
  getUsage(@Principal() actor: Actor, @Param("id") id: string) {
    return this.billing.usage(actor, parse(z.uuid(), id));
  }
  @Get("invoices")
  @Permission("billing.read")
  listInvoices(@Principal() actor: Actor, @Query() query: unknown) {
    return this.billing.list(
      actor,
      parse(pageInput, query),
      "invoices",
      invoiceView,
    );
  }
  @Get("invoices/:id")
  @Permission("billing.read")
  getInvoice(@Principal() actor: Actor, @Param("id") id: string) {
    return this.billing.getInvoice(actor, parse(z.uuid(), id));
  }
}
@Module({ controllers: [BillingController], providers: [BillingService] })
class BillingModule {}
export const service = {
  name: "billing",
  module: BillingModule,
  schema: `
CREATE TABLE IF NOT EXISTS billing_plans (
  id uuid PRIMARY KEY, organization_id text NOT NULL, code text NOT NULL, version integer NOT NULL CHECK(version>0), name text NOT NULL,
  price bigint NOT NULL CHECK(price>=0 AND price<=999999999999999), currency text NOT NULL CHECK(currency IN ('IRR','USD','EUR')),
  period_days integer NOT NULL CHECK(period_days BETWEEN 1 AND 366), quotas jsonb NOT NULL, creator text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,code,version), UNIQUE(organization_id,id)
);
CREATE INDEX IF NOT EXISTS billing_plans_org_idx ON billing_plans(organization_id,id);
CREATE TABLE IF NOT EXISTS billing_accounts (
  organization_id text NOT NULL, customer_ref text NOT NULL, PRIMARY KEY(organization_id,customer_ref)
);
CREATE TABLE IF NOT EXISTS billing_subscriptions (
  id uuid PRIMARY KEY, organization_id text NOT NULL, idempotency_key text NOT NULL, customer_ref text NOT NULL, plan_id uuid NOT NULL,
  starts_at timestamptz NOT NULL, ends_at timestamptz NOT NULL CHECK(ends_at>starts_at), price bigint NOT NULL CHECK(price>=0 AND price<=999999999999999),
  currency text NOT NULL CHECK(currency IN ('IRR','USD','EUR')), quotas jsonb NOT NULL, creator text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(organization_id,idempotency_key), UNIQUE(organization_id,id), FOREIGN KEY(organization_id,plan_id) REFERENCES billing_plans(organization_id,id),
  FOREIGN KEY(organization_id,customer_ref) REFERENCES billing_accounts(organization_id,customer_ref)
);
CREATE INDEX IF NOT EXISTS billing_subs_org_idx ON billing_subscriptions(organization_id,id);
CREATE INDEX IF NOT EXISTS billing_subs_period_idx ON billing_subscriptions(organization_id,customer_ref,starts_at,ends_at);
CREATE TABLE IF NOT EXISTS billing_invoices (
  id uuid PRIMARY KEY, organization_id text NOT NULL, subscription_id uuid NOT NULL, customer_ref text NOT NULL,
  amount bigint NOT NULL CHECK(amount>=0 AND amount<=999999999999999), currency text NOT NULL CHECK(currency IN ('IRR','USD','EUR')),
  issued_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,subscription_id),
  FOREIGN KEY(organization_id,subscription_id) REFERENCES billing_subscriptions(organization_id,id)
);
CREATE INDEX IF NOT EXISTS billing_invoices_org_idx ON billing_invoices(organization_id,id);
CREATE TABLE IF NOT EXISTS billing_usage (
  id uuid PRIMARY KEY, organization_id text NOT NULL, subscription_id uuid NOT NULL, idempotency_key text NOT NULL,
  metric text NOT NULL, quantity bigint NOT NULL CHECK(quantity>0 AND quantity<=999999999999999), actor text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(organization_id,idempotency_key),
  FOREIGN KEY(organization_id,subscription_id) REFERENCES billing_subscriptions(organization_id,id)
);
CREATE INDEX IF NOT EXISTS billing_usage_metric_idx ON billing_usage(organization_id,subscription_id,metric);
CREATE TABLE IF NOT EXISTS billing_fulfillment_outbox (
  organization_id text NOT NULL, subscription_id uuid NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','leased','delivered','dead')),
  attempts integer NOT NULL DEFAULT 0 CHECK(attempts BETWEEN 0 AND 8),
  available_at timestamptz NOT NULL DEFAULT now(),
  lease_id uuid, lease_until timestamptz, target_digest text, last_error text,
  entitlement_id uuid, delivered_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(organization_id,subscription_id),
  FOREIGN KEY(organization_id,subscription_id) REFERENCES billing_subscriptions(organization_id,id),
  FOREIGN KEY(organization_id,subscription_id) REFERENCES billing_invoices(organization_id,subscription_id),
  CHECK((state='leased')=(lease_id IS NOT NULL AND lease_until IS NOT NULL)),
  CHECK((state='delivered')=(entitlement_id IS NOT NULL AND delivered_at IS NOT NULL))
);
CREATE INDEX IF NOT EXISTS billing_fulfillment_pending_idx ON billing_fulfillment_outbox(organization_id,available_at,created_at,subscription_id) WHERE state IN ('pending','leased');
`,
};
