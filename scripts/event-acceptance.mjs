import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:http";
import { Pool } from "pg";
import { spawn } from "node:child_process";
import { once } from "node:events";
import {
  createService,
  Database as WcpDb,
} from "../dist/packages/runtime/src/index.js";
import { createDispatcher } from "../dist/services/ticketing/src/outbox.js";
const temp = mkdtempSync(join(tmpdir(), "wcp-events-")),
  central = "http://127.0.0.1:18092";
Object.assign(process.env, {
  PUBLIC_ORIGIN: central,
  IAM_TEST_DB: "memory",
  IAM_SECRETS_FILE: join(temp, "secrets.json"),
  OTP_MODE: "sandbox",
  EMAIL_MODE: "sandbox",
  CAPTCHA_MODE: "disabled",
  NODE_ENV: "test",
});
delete process.env.DATABASE_URL;
delete process.env.IMBRIA_REDIS_URL;
const root = resolve(process.env.IMBRIA_REPO_DIR ?? "../iam-lifecycle"),
  load = (p) => import(pathToFileURL(join(root, "apps/api/dist", p)).href);
const { provisionSecrets } = await load("platform/config.js");
provisionSecrets();
const { createApp } = await load("main.js"),
  { Database } = await load("platform/db.js"),
  { createClientSecret } = await load("protocol/client-policy.js");
const iam = await createApp(),
  apps = [];
let proxy, nativeAdmin, nativeDbName, ticketDatabaseUrl;
try {
  await iam.listen(18092, "127.0.0.1");
  const db = iam.get(Database),
    org = randomUUID(),
    other = randomUUID();
  await db.query(
    "INSERT INTO organizations(id,slug,name) VALUES($1,'event-a','Event A'),($2,'event-b','Event B')",
    [org, other],
  );
  async function machine(name, tenant, scopes) {
    const target = name + "-target",
      clientId = name + "-machine",
      s = createClientSecret(target),
      m = createClientSecret(clientId);
    await db.query(
      "INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,'[\"http://127.0.0.1:18777/callback\"]','[]','confidential',$3)",
      [target, tenant, s.ciphertext],
    );
    for (const p of scopes)
      await db.query(
        "INSERT INTO permissions(application_id,code) VALUES($1,$2)",
        [target, p],
      );
    await db.query(
      "INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",
      [clientId, tenant, m.ciphertext, target, JSON.stringify(scopes)],
    );
    return {
      clientId,
      clientSecret: m.secret,
      resource: target,
      org: tenant,
      scopes,
    };
  }
  if (process.env.WCP_TEST_NATIVE_POSTGRES === "1") {
    const u = new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL ?? "");
    if (
      !["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
      u.pathname !== "/postgres" ||
      u.username !== "wcp_ci"
    )
      throw Error("Use isolated native test PostgreSQL only");
    nativeAdmin = new Pool({ connectionString: u.href });
    nativeDbName = "wcp_event_" + randomUUID().replaceAll("-", "") + "_ci";
    await nativeAdmin.query("CREATE DATABASE " + nativeDbName);
    u.pathname = "/" + nativeDbName;
    ticketDatabaseUrl = u.href;
  }
  const ticket = await machine("bridge-ticket", org, ["ticketing.write"]),
    foreign = await machine("bridge-foreign", other, ["ticketing.write"]);
  const audit = await machine("bridge-audit", org, [
    "audit.ingest",
    "audit.read",
  ]);
  const notification = await machine("bridge-notify", org, [
    "notification.send",
    "notification.templates.write",
    "notification.read",
    "notification.sandbox.dispatch",
    "notification.sandbox.read",
  ]);
  for (const [name, defs] of [
    ["ticketing", [ticket, foreign]],
    ["audit", [audit]],
    ["notification", [notification]],
  ]) {
    const { service } = await import(
      "../dist/services/" + name + "/src/index.js"
    );
    const app = await createService(service, {
      issuer: central + "/oidc",
      resources: Object.fromEntries(defs.map((x) => [x.resource, x.org])),
      dataDir: "memory://",
      ...(name === "ticketing" && ticketDatabaseUrl
        ? { databaseUrl: ticketDatabaseUrl }
        : {}),
    });
    apps.push(app);
    await app.listen(0, "127.0.0.1");
    for (const d of defs) d.baseUrl = (await app.getUrl()) + "/";
  }
  async function token(r, scope) {
    const res = await fetch(central + "/oidc/token", {
      method: "POST",
      headers: {
        authorization:
          "Basic " +
          Buffer.from(r.clientId + ":" + r.clientSecret).toString("base64"),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        resource: "urn:imbria:api:" + r.resource,
        scope,
      }),
    });
    assert.equal(res.status, 200);
    return (await res.json()).access_token;
  }
  async function request(r, scope, method, path, body) {
    const res = await fetch(new URL(path, r.baseUrl), {
      method,
      headers: {
        authorization: "Bearer " + (await token(r, scope)),
        "x-imbria-resource": r.resource,
        ...(body ? { "content-type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    return { status: res.status, data: await res.json() };
  }
  const prepared = await request(
    notification,
    "notification.templates.write",
    "POST",
    "/api/v1/notification/templates",
    {
      code: "ticket-update",
      channel: "email",
      subject: "Ticket update",
      body: "Ticket {{ticketId}} {{eventType}}",
    },
  );
  assert.equal(prepared.status, 201);
  const body = {
    idempotencyKey: "event-ticket-create",
    title: "Private title",
    message: "Private message",
    priority: "normal",
  };
  const created = await request(
    ticket,
    "ticketing.write",
    "POST",
    "/api/v1/ticketing/tickets",
    body,
  );
  assert.equal(created.status, 201);
  const again = await request(
    ticket,
    "ticketing.write",
    "POST",
    "/api/v1/ticketing/tickets",
    body,
  );
  assert.equal(again.data.ticket.id, created.data.ticket.id);
  assert.equal(
    (
      await request(
        foreign,
        "ticketing.write",
        "POST",
        "/api/v1/ticketing/tickets",
        { ...body, idempotencyKey: "foreign-event" },
      )
    ).status,
    201,
  );
  const ticketDb = apps[0].get(WcpDb);
  let rows = await ticketDb.query(
    "SELECT * FROM ticket_outbox ORDER BY organization_id,sink",
  );
  assert.equal(rows.length, 4);
  assert.ok(!JSON.stringify(rows).includes("Private message"));
  assert.ok(!JSON.stringify(rows).includes("Private title"));
  // Simulate the audit service committing successfully but dropping its reply.
  let drop = true;
  proxy = createServer(async (req, res) => {
    try {
      let body = "";
      for await (const chunk of req) body += chunk;
      const r = await fetch(new URL(req.url, audit.baseUrl), {
        method: req.method,
        headers: {
          authorization: req.headers.authorization,
          "x-imbria-resource": req.headers["x-imbria-resource"],
          "content-type": "application/json",
        },
        body,
      });
      const bytes = await r.text();
      if (drop) {
        drop = false;
        res.destroy();
        return;
      }
      res.writeHead(r.status, { "content-type": "application/json" });
      res.end(bytes);
    } catch {
      res.writeHead(502);
      res.end("{}");
    }
  });
  await new Promise((r) => proxy.listen(0, "127.0.0.1", r));
  const endpoint = (x) => ({
    resource: x.resource,
    clientId: x.clientId,
    clientSecret: x.clientSecret,
    baseUrl: x.baseUrl,
  });
  const config = {
    issuer: central + "/oidc",
    tenants: [
      {
        organizationId: org,
        audit: {
          ...endpoint(audit),
          baseUrl: "http://127.0.0.1:" + proxy.address().port + "/",
        },
        notification: {
          ...endpoint(notification),
          template: "ticket-update",
          version: 1,
          recipient: "support@example.invalid",
        },
      },
    ],
  };
  const dispatcher = createDispatcher(ticketDb, config);
  await Promise.all([dispatcher.tick(), dispatcher.tick(), dispatcher.tick()]);
  rows = await ticketDb.query(
    "SELECT * FROM ticket_outbox WHERE organization_id=$1",
    [org],
  );
  assert.equal(rows.find((r) => r.sink === "audit").state, "pending");
  assert.equal(rows.find((r) => r.sink === "notification").state, "delivered");
  await ticketDb.query(
    "UPDATE ticket_outbox SET available_at=now() WHERE organization_id=$1 AND sink='audit'",
    [org],
  );
  await dispatcher.tick();
  rows = await ticketDb.query(
    "SELECT * FROM ticket_outbox WHERE organization_id=$1",
    [org],
  );
  assert.ok(rows.every((r) => r.state === "delivered"));
  assert.equal(rows.find((r) => r.sink === "audit").attempts, 2);
  const auditList = await request(
    audit,
    "audit.read",
    "GET",
    "/api/v1/audit/events",
  );
  assert.equal(auditList.status, 200);
  assert.equal(auditList.data.items.length, 1);
  const notices = await request(
    notification,
    "notification.read",
    "GET",
    "/api/v1/notification/messages",
  );
  assert.equal(notices.data.length, 1);
  assert.equal(
    (
      await request(
        notification,
        "notification.sandbox.dispatch",
        "POST",
        "/api/v1/notification/sandbox/dispatch",
        {},
      )
    ).data.processed,
    1,
  );
  const inbox = await request(
    notification,
    "notification.sandbox.read",
    "GET",
    "/api/v1/notification/sandbox/inbox/" + notices.data[0].id,
  );
  assert.equal(inbox.status, 200);
  assert.ok(inbox.data.body.includes(created.data.ticket.id));
  assert.ok(!inbox.data.body.includes("Private"));
  assert.ok(
    (
      await ticketDb.query(
        "SELECT * FROM ticket_outbox WHERE organization_id=$1",
        [other],
      )
    ).every((r) => r.state === "pending"),
  );
  // Unchanged event identity, but changed target on retry is held, not dispatched.
  await ticketDb.query(
    "UPDATE ticket_outbox SET state='pending',available_at=now() WHERE organization_id=$1 AND sink='notification'",
    [org],
  );
  const changed = createDispatcher(ticketDb, {
    ...config,
    tenants: [
      {
        ...config.tenants[0],
        notification: {
          ...config.tenants[0].notification,
          recipient: "other@example.invalid",
        },
      },
    ],
  });
  await changed.tick();
  assert.equal(
    (
      await ticketDb.query(
        "SELECT state,last_error FROM ticket_outbox WHERE organization_id=$1 AND sink='notification'",
        [org],
      )
    )[0].last_error,
    "target_changed",
  );
  assert.equal(
    (
      await request(
        notification,
        "notification.read",
        "GET",
        "/api/v1/notification/messages",
      )
    ).data.length,
    1,
  );
  const invalidTenant = createDispatcher(ticketDb, {
    issuer: central + "/oidc",
    tenants: [
      {
        organizationId: other,
        audit: endpoint(audit),
        notification: {
          ...endpoint(notification),
          template: "ticket-update",
          version: 1,
          recipient: "support@example.invalid",
        },
      },
    ],
  });
  await invalidTenant.tick();
  assert.ok(
    (
      await ticketDb.query(
        "SELECT state,last_error FROM ticket_outbox WHERE organization_id=$1",
        [other],
      )
    ).every((r) => r.state === "dead" && r.last_error === "tenant_denied"),
  );
  assert.equal(
    (await request(audit, "audit.read", "GET", "/api/v1/audit/events")).data
      .items.length,
    1,
  );
  assert.equal(
    (
      await request(
        notification,
        "notification.read",
        "GET",
        "/api/v1/notification/messages",
      )
    ).data.length,
    1,
  );
  if (ticketDatabaseUrl) {
    const second = await request(
      ticket,
      "ticketing.write",
      "POST",
      "/api/v1/ticketing/tickets",
      { ...body, idempotencyKey: "event-ticket-second" },
    );
    assert.equal(second.status, 201);
    const worker = spawn(
      process.execPath,
      ["dist/scripts/ticket-outbox-worker.js"],
      {
        env: {
          ...process.env,
          NODE_ENV: "test",
          DATABASE_URL: ticketDatabaseUrl,
          IMBRIA_ISSUER: central + "/oidc",
          WCP_OUTBOX_TARGETS: JSON.stringify(config.tenants),
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    const done = once(worker, "exit");
    try {
      let delivered = false;
      for (let i = 0; i < 80; i++) {
        const rr = await ticketDb.query(
          "SELECT state FROM ticket_outbox WHERE ticket_id=$1",
          [second.data.ticket.id],
        );
        if (rr.length === 2 && rr.every((x) => x.state === "delivered")) {
          delivered = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 200));
      }
      assert.equal(delivered, true);
      assert.equal(
        (await request(audit, "audit.read", "GET", "/api/v1/audit/events")).data
          .items.length,
        2,
      );
      assert.equal(
        (
          await request(
            notification,
            "notification.read",
            "GET",
            "/api/v1/notification/messages",
          )
        ).data.length,
        2,
      );
      console.log("Native PostgreSQL independent ticket outbox worker passed");
    } finally {
      worker.kill("SIGTERM");
      assert.equal((await done)[0], 0);
    }
  }
  console.log(
    "Real three-service ticket outbox: atomic event, actual OAuth machine scope, concurrent claims, lost acknowledgement replay (one audit event), sandbox notice, tenant isolation and changed target fail closed.",
  );
} finally {
  if (proxy) await new Promise((r) => proxy.close(r));
  for (const app of apps.reverse()) await app.close();
  if (nativeAdmin) {
    if (nativeDbName)
      await nativeAdmin.query("DROP DATABASE IF EXISTS " + nativeDbName);
    await nativeAdmin.end();
  }
  await iam.close();
  rmSync(temp, { recursive: true, force: true });
}
