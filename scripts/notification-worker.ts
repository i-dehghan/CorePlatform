import { Database } from "../packages/runtime/src/index.js";
import {
  service,
  dispatchSandbox,
} from "../services/notification/src/index.js";
if (process.env.NODE_ENV === "production" || !process.env.DATABASE_URL)
  throw new Error(
    "Sandbox worker requires a dedicated development PostgreSQL DATABASE_URL",
  );
const db = new Database({
  name: "notification",
  databaseUrl: process.env.DATABASE_URL,
});
let stopping = false;
process.on("SIGINT", () => {
  stopping = true;
});
process.on("SIGTERM", () => {
  stopping = true;
});
try {
  await db.migrate(service.name, service.schema);
  while (!stopping) {
    try {
      await dispatchSandbox(db, null, 50);
    } catch {
      console.warn("Sandbox notification dispatch unavailable");
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
} finally {
  await db.onModuleDestroy();
}
