import { Database } from "../packages/runtime/src/index.js";
import { service } from "../services/billing/src/index.js";
import { createFulfillmentDispatcher } from "../services/billing/src/fulfillment-outbox.js";

if (
  process.env.NODE_ENV === "production" ||
  !process.env.DATABASE_URL ||
  !process.env.IMBRIA_ISSUER ||
  !process.env.WCP_BILLING_FULFILLMENT_TARGETS
) throw Error("Dedicated nonproduction billing DB and explicit fulfillment targets required");

const db = new Database({ name: "billing", databaseUrl: process.env.DATABASE_URL });
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"] as const) process.on(sig, () => { stopping = true; });
try {
  const worker = createFulfillmentDispatcher(db, {
    issuer: process.env.IMBRIA_ISSUER,
    tenants: JSON.parse(process.env.WCP_BILLING_FULFILLMENT_TARGETS),
  });
  await db.migrate(service.name, service.schema);
  while (!stopping) {
    try {
      await worker.tick();
    } catch {
      console.warn("Billing fulfillment outbox temporarily unavailable");
    }
    await new Promise((resolve) => setTimeout(resolve, 1000));
  }
} catch {
  // Never emit config parsing errors which may include supplied credentials.
  throw Error("Billing fulfillment initialization failed");
} finally {
  await db.onModuleDestroy();
}
