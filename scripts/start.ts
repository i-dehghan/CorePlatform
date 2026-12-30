import { resolve } from "node:path";
import {
  createService,
  type ServiceDefinition,
} from "../packages/runtime/src/index.js";
const modules: Record<string, () => Promise<{ service: ServiceDefinition }>> = {
  notification: () => import("../services/notification/src/index.js"),
  gateway: () => import("../services/gateway/src/index.js"),
  files: () => import("../services/files/src/index.js"),
  audit: () => import("../services/audit/src/index.js"),
  workflow: () => import("../services/workflow/src/index.js"),
  payment: () => import("../services/payment/src/index.js"),
  billing: () => import("../services/billing/src/index.js"),
  ticketing: () => import("../services/ticketing/src/index.js"),
  events: () => import("../services/events/src/index.js"),
  configuration: () => import("../services/configuration/src/index.js"),
  vault: () => import("../services/vault/src/index.js"),
};
const name = process.argv[2] ?? process.env.SERVICE_NAME ?? "";
if (!Object.hasOwn(modules, name))
  throw new Error("Choose a service: " + Object.keys(modules).join(", "));
const production = process.env.NODE_ENV === "production";
if (production && ["notification", "payment", "vault"].includes(name))
  throw new Error(
    "Sandbox-only service is not approved for production",
  );
if(name==="vault"&&!process.env.DATABASE_URL&&process.env.WCP_VAULT_ALLOW_PGLITE!=="1")
  throw new Error("Vault requires a dedicated native PostgreSQL database; explicit synthetic PGlite only for tests");
if (!process.env.IMBRIA_ISSUER || !process.env.IMBRIA_RESOURCES)
  throw new Error("Configure IMBRIA_ISSUER and IMBRIA_RESOURCES");
const resources = JSON.parse(process.env.IMBRIA_RESOURCES);
const port = Number(process.env.PORT ?? 8090);
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw new Error("Invalid PORT");
const { service } = await modules[name]();
const app = await createService(service, {
  issuer: process.env.IMBRIA_ISSUER,
  resources,
  production,
  databaseUrl: process.env.DATABASE_URL,
  dataDir: resolve(process.env.DATA_DIR ?? `.data/${name}`),
});
app.enableShutdownHooks();
await app.listen(port, process.env.HOST ?? "127.0.0.1");
console.log(`${name} listening at ${await app.getUrl()}`);
