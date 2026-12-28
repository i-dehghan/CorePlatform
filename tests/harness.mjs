import { createServer } from "node:http";
import { createService, Database } from "../dist/packages/runtime/src/index.js";
import { Pool } from "pg";
import { randomBytes } from "node:crypto";
export const ORG_A = "00000000-0000-4000-8000-000000000001",
  ORG_B = "00000000-0000-4000-8000-000000000002";
export async function withService(def, fn, opts = {}) {
  const resources = opts.resources ?? { [`${def.name}-a`]: ORG_A, [`${def.name}-b`]: ORG_B };
  const tokens = opts.tokens ?? {
    "tenant-a": { org: ORG_A, client: "machine-a" },
    "tenant-a2": { org: ORG_A, client: "machine-a2" },
    "tenant-b": { org: ORG_B, client: "machine-b" },
    "user-a": { org: ORG_A, subject: "10000000-0000-4000-8000-000000000001" },
    "user-a2": { org: ORG_A, subject: "10000000-0000-4000-8000-000000000002" },
    "user-b": { org: ORG_B, subject: "10000000-0000-4000-8000-000000000003" },
  };
  let isDown = false;
  let denied = new Set();
  let base;
  const auth = createServer(async (req, res) => {
    const send = (status, body) => {
      res.writeHead(status, { "content-type": "application/json" });
      res.end(JSON.stringify(body));
    };
    if (isDown) return send(503, {});
    const token = req.headers.authorization?.replace(/^Bearer /, "");
    const p = tokens[token];
    if (!p && token !== "denied") return send(401, {});
    const expected = p?.resource ?? `${def.name}-${p?.org === ORG_B ? "b" : "a"}`;
    if (req.url === "/api/v1/service/check") {
      if (p?.subject) return send(401, {});
      let body = "";
      for await (const chunk of req) body += chunk;
      const { resource, permission } = JSON.parse(body);
      if (resource !== expected) return send(403, {});
      return send(201, {
        allowed: token !== "denied" && !denied.has(token + ":" + permission) &&
          (!p?.permissions || p.permissions.includes(permission)),
        clientId: p?.client ?? "denied",
        organizationId: p?.org ?? ORG_A,
        audience: `urn:imbria:api:${expected}`,
      });
    }
    if (req.url === "/api/v1/profile" && p?.subject) {
      const permissions =
        p.permissions ?? opts.userPermissions ??
        [
          "read",
          "write",
          "define",
          "start",
          "transition",
          "approve",
          "reject",
          "ingest",
          "download",
          "upload",
          "invoke",
          "manage",
          "usage.write",
          "sandbox.settle",
        ].map((x) => `${def.name}.${x}`);
      return send(200, {
        issuer: base + "/oidc",
        application: expected,
        organizationId: p.org,
        subject: p.subject,
        tokenExpiresAt: Math.floor(Date.now() / 1000) + 180,
        permissions: permissions.filter((x) => !denied.has(token + ":" + x)),
      });
    }
    return send(401, {});
  });
  await new Promise((resolve) => auth.listen(0, "127.0.0.1", resolve));
  base = `http://127.0.0.1:${auth.address().port}`;
  let app, admin, dbName, databaseUrl;
  try {
    if (process.env.WCP_TEST_NATIVE_POSTGRES === "1") {
      const u = new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL ?? "");
      if (
        !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
        u.pathname !== "/postgres" ||
        u.username !== "wcp_ci"
      )
        throw new Error(
          "Native tests require isolated loopback PostgreSQL wcp_ci/postgres",
        );
      admin = new Pool({ connectionString: u.href });
      dbName = "wcp_" + def.name + "_" + randomBytes(6).toString("hex") + "_ci";
      await admin.query("CREATE DATABASE " + dbName);
      u.pathname = "/" + dbName;
      databaseUrl = u.href;
    }
    app = await createService(def, {
      issuer: base + "/oidc",
      resources,
      dataDir: "memory://",
      databaseUrl,
      ...(opts.serviceOptions ?? {}),
    });
    await app.listen(0, "127.0.0.1");
    const endpoint = await app.getUrl();
    const request = (
      method,
      path,
      { token = "tenant-a", body, headers = {} } = {},
    ) =>
      fetch(endpoint + path, {
        method,
        headers: {
          ...(token ? { authorization: `Bearer ${token}` } : {}),
          "x-imbria-resource": tokens[token]?.resource ?? `${def.name}-${tokens[token]?.org === ORG_B ? "b" : "a"}`,
          ...(body === undefined ? {} : { "content-type": "application/json" }),
          ...headers,
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "manual",
      });
    await fn({
      request,
      base: endpoint,
      databaseUrl,
      db: app.get(Database),
      deny: (token, permission) => denied.add(token + ":" + permission),
      setIdentityDown: (down) => {
        isDown = down;
      },
      resources,
    });
  } finally {
    try {
      await app?.close();
      if (admin && dbName)
        await admin.query("DROP DATABASE IF EXISTS " + dbName);
    } finally {
      await admin?.end();
      auth.closeAllConnections();
      await new Promise((resolve) => auth.close(resolve));
    }
  }
}
