// Run against a local, pinned checkout of Imbria; never against a live server.
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Pool } from "pg";
import { createService } from "../dist/packages/runtime/src/index.js";
const root = resolve(process.env.IMBRIA_REPO_DIR ?? "../iam-lifecycle");
const temp = mkdtempSync(join(tmpdir(), "wcp-real-imbria-"));
const central = "http://127.0.0.1:18097";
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
let nativeAdmin;
const nativeDbs = [];
async function disposableDb(label) {
  if (process.env.WCP_IMBRIA_ACCEPTANCE_NATIVE !== "1") return undefined;
  const u = new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL ?? "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
      u.pathname !== "/postgres" || u.username !== "wcp_ci" ||
      !/^[a-z][a-z0-9_]{0,20}$/.test(label))
    throw Error("Use isolated loopback wcp_ci/postgres only");
  nativeAdmin ??= new Pool({connectionString:u.href});
  const name = "wcp_oauth_" + label + "_" + randomBytes(8).toString("hex") + "_ci";
  await nativeAdmin.query("CREATE DATABASE " + name);
  nativeDbs.push(name);
  u.pathname = "/" + name;
  return u.href;
}

const load = (path) =>
  import(pathToFileURL(join(root, "apps/api/dist", path)).href);
let iam, app;
try {
const identityDb = await disposableDb("identity");
if (identityDb) process.env.DATABASE_URL = identityDb;
const { provisionSecrets } = await load("platform/config.js");
provisionSecrets();
const { hashPassword } = await load("identity/service.js");
const { createApp } = await load("main.js");
const { Database } = await load("platform/db.js");
const { createClientSecret } = await load("protocol/client-policy.js");
iam = await createApp();
const specs = [
  ["notification", "/api/v1/notification/messages", "notification.read"],
  ["gateway", "/api/v1/gateway/routes", "gateway.read"],
  ["files", "/api/v1/files", "files.read"],
  ["audit", "/api/v1/audit/events", "audit.read"],
  ["workflow", "/api/v1/workflow/definitions", "workflow.read"],
  ["payment", "/api/v1/payment/intents", "payment.read"],
  ["billing", "/api/v1/billing/plans", "billing.read"],
  ["ticketing", "/api/v1/ticketing/tickets", "ticketing.read"],
  ["events", "/api/v1/events/records", "events.read"],
  ["configuration", "/api/v1/configuration/products", "configuration.read"],
];
const cookies = new Map();
async function browser(path, options = {}) {
  const headers = { ...(options.headers ?? {}) };
  if (cookies.size)
    headers.Cookie = [...cookies].map(([k, v]) => k + "=" + v).join("; ");
  const r = await fetch(new URL(path, central), {
    ...options,
    headers,
    redirect: "manual",
    signal: AbortSignal.timeout(10000),
  });
  for (const c of r.headers.getSetCookie()) {
    const pair = c.split(";")[0],
      i = pair.indexOf("=");
    if (pair.slice(i + 1) === "") cookies.delete(pair.slice(0, i));
    else cookies.set(pair.slice(0, i), pair.slice(i + 1));
  }
  return r;
}
async function userToken(target, secret, password) {
  const callback = "http://127.0.0.1:18777/callback",
    verifier = randomBytes(32).toString("base64url"),
    state = randomUUID();
  let r = await browser(
    "/oidc/auth?" +
      new URLSearchParams({
        client_id: target,
        redirect_uri: callback,
        response_type: "code",
        scope: "openid profile",
        state,
        nonce: randomUUID(),
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
        code_challenge_method: "S256",
      }),
  );
  let prompted = false;
  for (let i = 0; i < 12; i++) {
    const loc = r.headers.get("location");
    assert.ok(loc, "Expected OIDC redirect " + r.status);
    const u = new URL(loc, central);
    if (u.href.startsWith(callback)) {
      assert.equal(u.searchParams.get("state"), state);
      assert.ok(u.searchParams.get("code"));
      const t = await browser("/oidc/token", {
        method: "POST",
        headers: {
          authorization:
            "Basic " + Buffer.from(target + ":" + secret).toString("base64"),
          "content-type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({
          grant_type: "authorization_code",
          code: u.searchParams.get("code"),
          code_verifier: verifier,
          redirect_uri: callback,
        }),
      });
      assert.equal(t.status, 200, await t.clone().text());
      return { tokens: await t.json(), prompted };
    }
    if (u.pathname.startsWith("/interaction/")) {
      const d = await browser(u.pathname + "/details");
      assert.equal(d.status, 200);
      const details = await d.json();
      const login = details.prompt === "login";
      if (login) prompted = true;
      const next = await browser(
        u.pathname + (login ? "/password" : "/consent"),
        {
          method: "POST",
          headers: { origin: central, "content-type": "application/json" },
          body: JSON.stringify(
            login
              ? { identifier: "wcp-test-user", password }
              : { accept: true },
          ),
        },
      );
      assert.equal(next.status, 201, await next.clone().text());
      r = await browser((await next.json()).redirect);
    } else r = await browser(u.href);
  }
  throw new Error("OIDC redirect limit");
}
  await iam.listen(18097, "127.0.0.1");
  const db = iam.get(Database);
  const orgA = randomUUID(),
    orgB = randomUUID();
  await db.query(
    "INSERT INTO organizations(id,slug,name) VALUES($1,'wcp-test-a','Test A'),($2,'wcp-test-b','Test B')",
    [orgA, orgB],
  );
  const subject = randomUUID(),
    password = randomBytes(24).toString("base64url");
  await db.query(
    "INSERT INTO identities(id,email,username,name,password_hash) VALUES($1,'wcp-test@example.invalid','wcp-test-user','Test User',$2)",
    [subject, await hashPassword(password)],
  );
  await db.query(
    "INSERT INTO memberships(organization_id,identity_id) VALUES($1,$2),($3,$2)",
    [orgA, subject, orgB],
  );
  async function provision(name, org, permission) {
    const target = name + "-resource",
      machine = name + "-machine";
    const t = createClientSecret(target),
      m = createClientSecret(machine);
    await db.query(
      "INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,'[\"http://127.0.0.1:18777/callback\"]','[]','confidential',$3)",
      [target, org, t.ciphertext],
    );
    await db.query(
      "INSERT INTO permissions(application_id,code) VALUES($1,$2)",
      [target, permission],
    );
    const role = randomUUID();
    await db.query(
      "INSERT INTO roles(id,application_id,name) VALUES($1,$2,$3)",
      [role, target, "reader"],
    );
    await db.query(
      "INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",
      [role, target, permission],
    );
    await db.query(
      "INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",
      [subject, role],
    );
    await db.query(
      "INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",
      [machine, org, m.ciphertext, target, JSON.stringify([permission])],
    );
    const r = await fetch(central + "/oidc/token", {
      method: "POST",
      headers: {
        authorization:
          "Basic " + Buffer.from(machine + ":" + m.secret).toString("base64"),
        "content-type": "application/x-www-form-urlencoded",
      },
      body: new URLSearchParams({
        grant_type: "client_credentials",
        resource: "urn:imbria:api:" + target,
        scope: permission,
      }),
    });
    assert.equal(r.status, 200, await r.clone().text());
    return {
      target,
      token: (await r.json()).access_token,
      org,
      secret: t.secret,
    };
  }
  for (const [name, path, permission] of specs) {
    const a = await provision(name + "-a", orgA, permission),
      b = await provision(name + "-b", orgB, permission);
    const same =
      name === "notification"
        ? await provision(name + "-same", orgA, permission)
        : undefined;
    const { service } = await import(`../dist/services/${name}/src/index.js`);
    app = await createService(service, {
      issuer: central + "/oidc",
      resources: {
        [a.target]: orgA,
        [b.target]: orgB,
        ...(same ? { [same.target]: orgA } : {}),
      },
      dataDir: "memory://",
      databaseUrl: await disposableDb(name),
    });
    await app.listen(0, "127.0.0.1");
    const endpoint = await app.getUrl();
    const get = (token, target) =>
      fetch(endpoint + path, {
        headers: {
          authorization: "Bearer " + token,
          "x-imbria-resource": target,
        },
      });
    assert.equal((await get(a.token, a.target)).status, 200, name + " A valid");
    assert.equal((await get(b.token, b.target)).status, 200, name + " B valid");
    assert.equal(
      (await get(a.token, b.target)).status,
      403,
      name + " cross tenant",
    );
    assert.equal(
      (await get(b.token, a.target)).status,
      403,
      name + " reverse cross tenant",
    );
    assert.equal(
      (await get("not-a-token", a.target)).status,
      401,
      name + " fake token",
    );
    const user = await userToken(a.target, a.secret, password);
    assert.equal(
      user.prompted,
      name === "notification",
      name + " same tenant SSO expectation",
    );
    assert.equal(
      (await get(user.tokens.access_token, a.target)).status,
      200,
      name + " real user access token",
    );
    assert.equal(
      (await get(user.tokens.access_token, b.target)).status,
      403,
      name + " user cross tenant",
    );
    assert.equal(
      (await get(user.tokens.id_token, a.target)).status,
      401,
      name + " reject ID token",
    );
    if (same) {
      assert.equal(
        (await get(same.token, same.target)).status,
        200,
        "same-tenant separate machine audience works",
      );
      assert.equal(
        (await get(a.token, same.target)).status,
        403,
        "machine token is client-specific, even same tenant",
      );
      assert.equal(
        (await get(user.tokens.access_token, same.target)).status,
        403,
        "user token is client-specific, even same tenant",
      );
      const sameUser = await userToken(same.target, same.secret, password);
      assert.equal(sameUser.prompted, false, "same tenant silent SSO");
      assert.equal(
        (await get(sameUser.tokens.access_token, same.target)).status,
        200,
      );
      assert.equal(
        (await get(sameUser.tokens.access_token, a.target)).status,
        403,
      );
    }
    // The final service deliberately changes tenant only after every same-tenant
    // resource has proved silent SSO. A new service after this would correctly
    // require fresh authentication, not an IAM regression.
    if (name === specs.at(-1)[0]) {
      const otherUser = await userToken(b.target, b.secret, password);
      assert.equal(
        otherUser.prompted,
        true,
        "different tenant must reauthenticate",
      );
      assert.equal(
        (await get(otherUser.tokens.access_token, b.target)).status,
        200,
      );
      assert.equal(
        (await get(otherUser.tokens.access_token, a.target)).status,
        403,
      );
    }
    await db.query(
      "DELETE FROM role_permissions WHERE application_id=$1 AND code=$2",
      [a.target, permission],
    );
    assert.equal(
      (await get(user.tokens.access_token, a.target)).status,
      403,
      name + " immediate user permission removal",
    );
    await db.query(
      "DELETE FROM permissions WHERE application_id=$1 AND code=$2",
      [a.target, permission],
    );
    assert.equal(
      (await get(a.token, a.target)).status,
      401,
      name + " removed permission must fail closed",
    );
    assert.equal(
      (await get(b.token, b.target)).status,
      200,
      name + " other tenant preserved",
    );
    await app.close();
    app = undefined;
    console.log(
      `${name}: actual Imbria OAuth user + machine tokens, same-tenant SSO, audience, tenant isolation and live revocation passed`,
    );
  }
  console.log(
    "10 independent services accepted live Imbria sandbox-issued user and machine tokens.",
  );
} finally {
  await app?.close();
  await iam?.close();
  if (nativeAdmin) {
    for (const name of nativeDbs.reverse()) await nativeAdmin.query("DROP DATABASE " + name);
    await nativeAdmin.end();
  }
  rmSync(temp, { recursive: true, force: true });
}
