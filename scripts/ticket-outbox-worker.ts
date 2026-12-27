import { Database } from "../packages/runtime/src/index.js";
import { service } from "../services/ticketing/src/index.js";
import { createDispatcher } from "../services/ticketing/src/outbox.js";
if (
  process.env.NODE_ENV === "production" ||
  !process.env.DATABASE_URL ||
  !process.env.IMBRIA_ISSUER ||
  !process.env.WCP_OUTBOX_TARGETS
)
  throw Error(
    "Dedicated development ticketing DB and explicit sandbox outbox targets required",
  );
const db = new Database({
  name: "ticketing",
  databaseUrl: process.env.DATABASE_URL,
});
let stopping = false;
for (const sig of ["SIGINT", "SIGTERM"])
  process.on(sig, () => {
    stopping = true;
  });
try {
  await db.migrate(service.name, service.schema);
  const worker = createDispatcher(db, {
    issuer: process.env.IMBRIA_ISSUER,
    tenants: JSON.parse(process.env.WCP_OUTBOX_TARGETS),
  });
  while (!stopping) {
    try {
      await worker.tick();
    } catch {
      console.warn("Ticket outbox temporarily unavailable");
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
} finally {
  await db.onModuleDestroy();
}
