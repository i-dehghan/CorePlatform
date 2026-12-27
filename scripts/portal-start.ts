import { createPortal } from "../apps/admin-portal/server/portal.js";
if (
  !process.env.IMBRIA_ISSUER ||
  !process.env.PORTAL_ORIGIN ||
  !process.env.PORTAL_TENANTS
)
  throw Error("Set IMBRIA_ISSUER, PORTAL_ORIGIN, PORTAL_TENANTS securely");
const origin = new URL(process.env.PORTAL_ORIGIN);
const app = createPortal({
  issuer: process.env.IMBRIA_ISSUER,
  origin: origin.origin + "/",
  tenants: JSON.parse(process.env.PORTAL_TENANTS),
  production: process.env.NODE_ENV === "production",
});
const port = Number(process.env.PORT ?? (origin.port || 8089));
if (!Number.isInteger(port) || port < 1 || port > 65535)
  throw Error("Invalid PORT");
const server = app.listen(port, process.env.HOST ?? "127.0.0.1", () =>
  console.log("CorePlatform admin portal ready"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.on(signal, () => server.close());
