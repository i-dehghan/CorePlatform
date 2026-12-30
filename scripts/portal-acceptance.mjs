import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { randomUUID, randomBytes } from "node:crypto";
import { mkdtempSync, rmSync, mkdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:http";
import { Pool } from "pg";
import { VaultClient } from "../dist/packages/sdk/src/server.js";
import { createService } from "../dist/packages/runtime/src/index.js";
import {
  createPortal,
  names,
} from "../dist/apps/admin-portal/server/portal.js";
const temp = mkdtempSync(join(tmpdir(), "wcp-portal-"));
const vaultOnly=process.env.WCP_PORTAL_VAULT_ONLY==="1";
const configurationOnly = process.env.WCP_PORTAL_CONFIGURATION_STATUS_ONLY === "1";
const central = "http://127.0.0.1:18094",
  origin = "http://127.0.0.1:18095";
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
delete process.env.WCP_CONFIG_EVENT_ROUTES;
delete process.env.WCP_CONFIG_EVENT_SECRETS;
const root = resolve(process.env.IMBRIA_REPO_DIR ?? "../iam-lifecycle"),
  load = (p) => import(pathToFileURL(join(root, "apps/api/dist", p)).href);
let nativeAdmin;
const nativeDbs = [];
async function disposableDb(label) {
  if (process.env.WCP_TEST_NATIVE_POSTGRES !== "1") return undefined;
  const u = new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL ?? "");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(u.hostname) ||
      u.pathname !== "/postgres" || u.username !== "wcp_ci" ||
      !/^[a-z][a-z0-9_]{0,20}$/.test(label))
    throw Error("Use isolated loopback wcp_ci/postgres only");
  nativeAdmin ??= new Pool({connectionString:u.href});
  const name = "wcp_portal_" + label + "_" + randomBytes(8).toString("hex") + "_ci";
  await nativeAdmin.query("CREATE DATABASE " + name);
  nativeDbs.push(name);
  u.pathname = "/" + name;
  return u.href;
}
const apps = [];
let iam, browser, server, stub, storyServer;
const org = randomUUID(),
  other = randomUUID(),
  subject = randomUUID(),
  password = randomBytes(24).toString("base64url");
try {
  const identityDb = await disposableDb("identity");
  if (identityDb) process.env.DATABASE_URL = identityDb;
  const { provisionSecrets } = await load("platform/config.js");
  provisionSecrets();
  const { createApp } = await load("main.js"),
    { Database } = await load("platform/db.js"),
    { hashPassword } = await load("identity/service.js"),
    { createClientSecret } = await load("protocol/client-policy.js");
  iam = await createApp();
  await iam.listen(18094, "127.0.0.1");
  const db = iam.get(Database);
  await db.query(
    "INSERT INTO organizations(id,slug,name) VALUES($1,'portal-org','شرکت آزمایشی'),($2,'portal-other','سازمان دوم')",
    [org, other],
  );
  await db.query(
    "INSERT INTO identities(id,email,username,name,password_hash) VALUES($1,'portal-user@example.invalid','portal-user','مدیر آزمایشی',$2)",
    [subject, await hashPassword(password)],
  );
  await db.query(
    "INSERT INTO memberships(organization_id,identity_id) VALUES($1,$2),($3,$2)",
    [org, subject, other],
  );
  stub = createServer((_req, res) => {
    res.setHeader("content-type", "application/json");
    res.end(JSON.stringify({ ok: true }));
  });
  await new Promise((r) => stub.listen(0, "127.0.0.1", r));
  process.env.GATEWAY_UPSTREAMS = JSON.stringify({
    catalog: {
      url: "http://127.0.0.1:" + stub.address().port + "/catalog",
      organizations: [org],
      methods: ["GET"],
    },
  });
  const tenants = [
    { id: org, label: "شرکت آزمایشی", services: {} },
    { id: other, label: "سازمان دوم", services: {} },
  ];
  let vaultMarker;
  const vaultPermissions=["vault.write","vault.read"];
  async function provision(name, t) {
    const clientId = "portal-" + name + (t.id === org ? "-a" : "-b"),
      credential = createClientSecret(clientId),
      permissions = JSON.parse(
        readFileSync("docs/openapi/" + name + ".json", "utf8"),
      )["x-imbria-permissions"];
    const role = randomUUID();
    await db.query(
      "INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,$3,'[]','confidential',$4)",
      [
        clientId,
        t.id,
        JSON.stringify([origin + "/bff/callback"]),
        credential.ciphertext,
      ],
    );
    await db.query(
      "INSERT INTO roles(id,application_id,name) VALUES($1,$2,$3)",
      [role, clientId, "operator"],
    );
    for (const p of permissions) {
      await db.query(
        "INSERT INTO permissions(application_id,code) VALUES($1,$2)",
        [clientId, p],
      );
      if(name!=="vault"||p==="vault.metadata")await db.query(
        "INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",
        [role, clientId, p],
      );
    }
    await db.query(
      "INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",
      [subject, role],
    );
    return { clientId, clientSecret: credential.secret };
  }
  for (const name of vaultOnly?["notification","vault"]:configurationOnly ? ["notification","configuration"] : names.filter(n=>n!=="vault")) {
    const a = await provision(name, tenants[0]),
      b =
        ["notification","vault"].includes(name) ? await provision(name, tenants[1]) : undefined;
    if(name==="configuration"){
      process.env.WCP_CONFIG_PRODUCTS=JSON.stringify([
        {organizationId:org,product:"erp",environment:"sandbox",resource:a.clientId},
      ]);
      if(configurationOnly){
        // Metadata opt-in only; no worker or Event Bus send in this UI fixture.
        process.env.IMBRIA_ISSUER=central+"/oidc";
        process.env.WCP_CONFIG_EVENT_ROUTES=JSON.stringify([{
          organizationId:org,product:"erp",environment:"sandbox",sourceResource:a.clientId,
          eventResource:"portal-fixture-events",clientId:"portal-fixture-producer",
          endpoint:"http://127.0.0.1:9/",
        }]);
      }
    }
    if(name==="vault"){
      process.env.WCP_VAULT_ACTIVE_KEY="fixture-key";
      process.env.WCP_VAULT_LOCAL_KEYS=JSON.stringify({"fixture-key":randomBytes(32).toString("base64url")});
      process.env.WCP_VAULT_SCOPES=JSON.stringify([
        {organizationId:org,product:"erp",environment:"sandbox",resource:a.clientId},
        {organizationId:other,product:"foreign-erp",environment:"sandbox",resource:b.clientId},
      ]);
    }
    const { service } = await import(
      "../dist/services/" + name + "/src/index.js"
    );
    const app = await createService(service, {
      issuer: central + "/oidc",
      resources: { [a.clientId]: org, ...(b ? { [b.clientId]: other } : {}) },
      dataDir: "memory://",
      databaseUrl: await disposableDb(name),
    });
    apps.push(app);
    await app.listen(0, "127.0.0.1");
    const baseUrl = (await app.getUrl()) + "/";
    tenants[0].services[name] = { ...a, baseUrl };
    if (b) tenants[1].services[name] = { ...b, baseUrl };
    if(name==="vault"){
      const machine="portal-vault-fixture-machine",credential=createClientSecret(machine);
      await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",[machine,org,credential.ciphertext,a.clientId,JSON.stringify(vaultPermissions)]);
      const r=await fetch(central+"/oidc/token",{method:"POST",headers:{authorization:"Basic "+Buffer.from(machine+":"+credential.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+a.clientId,scope:vaultPermissions.join(" ")})});
      assert.equal(r.status,200);const token=(await r.json()).access_token;
      const sdk=new VaultClient({baseUrl,resource:a.clientId,token:async()=>token,allowLoopbackHttp:true});
      vaultMarker=randomBytes(32).toString("base64url");
      await sdk.write("erp","sandbox","fixture.secret",{expectedVersion:0,idempotencyKey:randomUUID(),valueBase64:vaultMarker});
      await sdk.write("erp","sandbox","fixture.secret",{expectedVersion:1,idempotencyKey:randomUUID(),valueBase64:randomBytes(32).toString("base64url")});
    }
  }
  server = createPortal({
    issuer: central + "/oidc",
    origin: origin + "/",
    tenants,
  }).listen(18095, "127.0.0.1");
  await new Promise((r) => server.once("listening", r));
  browser = await chromium.launch({
    executablePath: process.env.WCP_BROWSER_EXECUTABLE || undefined,
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const context = await browser.newContext({
      viewport: { width: 1440, height: 950 },
    }),
    page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin);
  await page
    .getByRole("heading", { name: "زیرساخت یکپارچه، مدیریت مستقل" })
    .waitFor();
  await page.getByRole("link", { name: "ورود با Imbria" }).click();
  await page
    .getByLabel("نام کاربری، ایمیل یا شماره موبایل")
    .fill("portal-user");
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
  await page.getByRole("button", { name: "تأیید و ادامه" }).click();
  await page.waitForURL(origin + "/#/notification");
  await page.getByRole("heading", { name: "قالب‌ها", exact: true }).waitFor();
  const release = JSON.parse(readFileSync("package.json","utf8")).version.replace(/[0-9]/g, digit => "۰۱۲۳۴۵۶۷۸۹"[Number(digit)]);
  await page.getByText("نسخه "+release+" · محیط آزمایشی",{exact:true}).waitFor();
  await page.getByRole("button",{name:"تنظیم ظاهر",exact:true}).click();
  await page.getByLabel("رنگ اصلی",{exact:true}).selectOption("teal");
  await page.getByLabel("تراکم نمایش",{exact:true}).selectOption("compact");
  await page.waitForFunction(()=>document.documentElement.dataset.palette==="teal"&&document.documentElement.dataset.density==="compact");
  await page.getByLabel("تراکم نمایش",{exact:true}).selectOption("comfortable");
  await page.getByRole("button",{name:"پایان",exact:true}).click();
  const api = (method, path, body) =>
    page.evaluate(
      async ({ method, path, body }) => {
        const r = await fetch("/bff/api/" + path, {
          method,
          headers: body ? { "content-type": "application/json" } : {},
          body: body ? JSON.stringify(body) : undefined,
        });
        return {
          status: r.status,
          data: r.headers.get("content-type")?.includes("json")
            ? await r.json()
            : null,
        };
      },
      { method, path, body },
    );
  const go = async (name) => {
    await page.goto(origin + "/#/" + name);
    await page.getByRole("link", { name: "اتصال با Imbria" }).click();
    await page.getByRole("button", { name: "تأیید و ادامه" }).click();
    await page.waitForURL(origin + "/#/" + name);
    await page.waitForFunction(
      () =>
        document.querySelector(".workspace-card") !== null &&
        !document.querySelector(".connect-card"),
    );
  };
  if(vaultOnly){
    const paths=[],bodies=[];
    page.on("request",r=>{if(r.url().includes("/bff/api/vault")){paths.push([r.method(),new URL(r.url()).pathname]);assert.equal(r.headers().authorization,undefined);}});
    page.on("response",async r=>{if(r.url().includes("/bff/api/vault")&&r.headers()["content-type"]?.includes("json")){try{bodies.push(await r.text());}catch{}}});
    await go("vault");
    await page.getByRole("heading",{name:"فضای امن فراداده"}).waitFor();
    await page.getByText("fixture.secret",{exact:true}).waitFor();
    const products=await api("GET","vault/products");assert.deepEqual(products.data,{items:[{product:"erp",environment:"sandbox"}]});
    const route="vault/products/erp/environments/sandbox/secrets";
    assert.equal((await api("GET",route+"/fixture.secret/value")).status,404);
    assert.equal((await api("POST",route+"/fixture.secret/revisions",{expectedVersion:2})).status,404);
    assert.equal((await api("POST",route+"/fixture.secret/versions/1/rewrap",{})).status,404);
    assert.equal((await api("GET",route+"?tenant=x")).status,404);
    assert.equal((await api("GET",route.replace("/erp/","/foreign-erp/"))).status,403);
    await page.getByRole("button",{name:"تاریخچه نسخه‌ها"}).click();
    const history=page.getByRole("region",{name:"تاریخچه نسخه‌ها"});
    await history.getByText("نسخه ۱",{exact:true}).waitFor();await history.getByText("نسخه ۲",{exact:true}).waitFor();
    const out=resolve(process.env.WCP_BROWSER_ARTIFACTS??temp);mkdirSync(out,{recursive:true});
    await page.screenshot({path:join(out,"vault-desktop-dark.png"),fullPage:true});
    for(const width of [390,320]){
      await page.setViewportSize({width,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
      await page.screenshot({path:join(out,"vault-mobile-"+width+".png"),fullPage:true});
    }
    await page.getByRole("button",{name:"تغییر پوسته"}).click();
    await page.screenshot({path:join(out,"vault-mobile-light.png"),fullPage:true});
    assert.ok(!JSON.stringify(bodies).includes(vaultMarker));assert.ok(!JSON.stringify(bodies).includes("valueBase64"));assert.ok(!JSON.stringify(bodies).includes("ciphertext"));
    assert.equal(await page.evaluate(()=>Object.keys(localStorage).concat(Object.keys(sessionStorage)).some(k=>/token|secret|bearer|auth|credential/i.test(k))),false);
    const oldResource=tenants[0].services.vault.clientId;
    await db.query("DELETE FROM role_permissions WHERE application_id=$1 AND code='vault.metadata'",[oldResource]);
    assert.ok([401,403].includes((await api("GET","vault/products")).status));
    await page.getByRole("button",{name:"تازه‌سازی محدوده‌ها"}).click();
    await page.getByRole("alert").filter({hasText:"دریافت اطلاعات مجاز نبود"}).waitFor();
    assert.equal(await page.getByText("fixture.secret",{exact:true}).count(),0);
    await page.getByLabel("سازمان",{exact:true}).selectOption(other);
    await page.getByRole("link",{name:"اتصال با Imbria"}).click();
    await page.getByLabel("نام کاربری، ایمیل یا شماره موبایل").fill("portal-user");
    await page.getByLabel("رمز عبور",{exact:true}).fill(password);
    await page.getByRole("button",{name:"ورود",exact:true}).click();
    await page.getByRole("button",{name:"تأیید و ادامه"}).click();
    await page.waitForURL(origin+"/#/vault");
    await page.getByText("هنوز سری در این محدوده ثبت نشده است.",{exact:true}).waitFor();
    assert.deepEqual((await api("GET","vault/products")).data,{items:[{product:"foreign-erp",environment:"sandbox"}]});
    assert.equal((await api("GET",route)).status,403);
    assert.equal(await page.getByText("fixture.secret",{exact:true}).count(),0);
    assert.deepEqual(errors,[]);
    console.log("Vault Chromium metadata-only: actual OAuth user sessions and machine seed, blocked value/write/rotate routes and foreign scope, strict response projection, RTL 1440/390/320 and theme, live revocation and tenant switch passed.");
  }else if(configurationOnly){
    await go("configuration");
    const configRoot="configuration/products/erp/environments/sandbox";
    const flag=await api("POST",configRoot+"/flags/status-fixture/revisions",{
      expectedVersion:0,idempotencyKey:"status-fixture",enabled:true,rolloutPercent:100,allowlist:[],denylist:[],
    });
    assert.equal(flag.status,201);
    await page.getByRole("button",{name:"وضعیت ارسال رویداد تغییرات",exact:true}).click();
    await page.getByLabel("کد محصول",{exact:true}).fill("erp");
    await page.getByRole("button",{name:"نمایش",exact:true}).click();
    await page.getByText("مسیر ارسال فعال",{exact:true}).waitFor();
    const status=page.getByRole("region",{name:"خلاصه وضعیت ارسال"});
    assert.equal(await status.locator("article").count(),4);
    assert.equal(await status.getByRole("article",{name:"در صف",exact:true}).locator("strong").innerText(),"۱");
    assert.equal(await status.getByRole("article",{name:"تحویل‌شده",exact:true}).locator("strong").innerText(),"۰");
    const response=await api("GET",configRoot+"/change-deliveries");
    assert.deepEqual(response.data.counts,{pending:1,leased:0,delivered:0,dead:0});
    const out=resolve(process.env.WCP_BROWSER_ARTIFACTS??temp);
    mkdirSync(out,{recursive:true});
    await page.screenshot({path:join(out,"configuration-status-desktop.png"),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth),true);
    await page.screenshot({path:join(out,"configuration-status-mobile.png"),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log("Real Chromium configuration status: actual BFF/Imbria operator session, configured route with durable pending change, Persian four-state cards and desktop/mobile geometry passed; no worker send.");
  }else{
  // Actual forms, not manually seeded business data.
  await page.getByRole("button", { name: "عملیات", exact: true }).click();
  await page.getByLabel("کد قالب").fill("portal-welcome");
  await page.getByLabel("متن پیام").fill("سلام {{name}}");
  await page.getByRole("button", { name: "ثبت درخواست" }).click();
  await page.getByText("عملیات با موفقیت انجام شد.").waitFor();
  assert.equal(
    (await api("GET", "notification/templates")).data[0].code,
    "portal-welcome",
  );
  await go("gateway");
  assert.equal(
    (
      await api("POST", "gateway/routes", {
        key: "catalog",
        version: 1,
        upstream: "catalog",
        method: "GET",
        requestsPerMinute: 20,
        enabled: true,
      })
    ).status,
    201,
  );
  assert.equal((await api("GET", "gateway/proxy/catalog/1")).status, 200);
  await go("files");
  await page.getByRole("button", { name: "عملیات", exact: true }).click();
  await page
    .getByLabel("انتخاب فایل (حداکثر 256 KiB)")
    .setInputFiles({
      name: "test.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("hello"),
    });
  await page.getByRole("button", { name: "ثبت درخواست" }).click();
  await page.getByText("عملیات با موفقیت انجام شد.").waitFor();
  assert.equal((await api("GET", "files")).data.items.length, 1);
  await go("audit");
  assert.equal(
    (
      await api("POST", "audit/events", {
        eventId: randomUUID(),
        source: "portal",
        action: "request.completed",
        category: "operation",
        severity: "info",
        outcome: "success",
        occurredAt: new Date().toISOString(),
      })
    ).status,
    200,
  );
  await go("workflow");
  assert.equal(
    (
      await api("POST", "workflow/definitions", {
        key: "approval",
        version: 1,
        name: "Approval",
        initial: "review",
        states: [
          {
            id: "review",
            terminal: false,
            transitions: [
              { action: "accept", to: "approved", kind: "approve" },
            ],
          },
          { id: "approved", terminal: true, transitions: [] },
        ],
      })
    ).status,
    201,
  );
  await go("payment");
  const pay = await api("POST", "payment/intents", {
    idempotencyKey: "portal-payment",
    amount: "120000",
    currency: "IRR",
    reference: "invoice-1",
  });
  assert.equal(pay.status, 201);
  assert.equal(
    (
      await api(
        "POST",
        "payment/intents/" + pay.data.id + "/sandbox-settlement",
        { idempotencyKey: "portal-settlement", outcome: "succeeded" },
      )
    ).status,
    201,
  );
  await go("billing");
  const plan = await api("POST", "billing/plans", {
    code: "free",
    version: 1,
    name: "Free",
    price: "0",
    currency: "IRR",
    periodDays: 30,
    quotas: { "api.calls": "100" },
  });
  assert.equal(plan.status, 201);
  const subscription = await api("POST", "billing/subscriptions", {
    idempotencyKey: "portal-fulfillment",
    customerRef: "buyer:" + other + ":portal-product",
    planId: plan.data.id,
    startsAt: new Date().toISOString(),
  });
  assert.equal(subscription.status, 201);
  const path = "billing/subscriptions/" + subscription.data.subscription.id + "/fulfillment";
  assert.equal((await api("GET", path)).data.state, "pending");
  await page.getByRole("button", { name: "وضعیت تخصیص در Imbria", exact: true }).click();
  await page.getByLabel("شناسه اشتراک", { exact: true }).fill(subscription.data.subscription.id);
  await page.getByRole("button", { name: "نمایش", exact: true }).click();
  await page.getByText("در انتظار پردازش", { exact: true }).waitFor();
  await go("events");
  const pull = await api("POST", "events/subscriptions", {name:"Portal inbox",eventType:"order.created",mode:"pull"});
  assert.equal(pull.status, 201);
  await page.getByRole("button", {name:"عملیات",exact:true}).click();
  await page.getByRole("button",{name:"انتشار رویداد",exact:true}).click();
  await page.getByRole("button",{name:"ثبت درخواست"}).click();
  await page.getByText("عملیات با موفقیت انجام شد.").waitFor();
  await page.getByRole("button", {name:"نمایش و جست‌وجو",exact:true}).click();
  await page.getByRole("button",{name:"صندوق دریافت",exact:true}).click();
  await page.getByLabel("شناسه اشتراک",{exact:true}).fill(pull.data.id);
  await page.getByRole("button",{name:"نمایش",exact:true}).click();
  await page.getByText("در انتظار پردازش",{exact:true}).waitFor();
  const eventInbox=await api("GET","events/subscriptions/"+pull.data.id+"/inbox");
  assert.equal(eventInbox.status,200);
  assert.equal(eventInbox.data.items.length,1);
  assert.equal((await api("POST","events/subscriptions/"+pull.data.id+"/inbox/"+eventInbox.data.items[0].id+"/ack",{})).status,201);
  const eventOut=resolve(process.env.WCP_BROWSER_ARTIFACTS??temp);
  mkdirSync(eventOut,{recursive:true});
  await page.screenshot({path:join(eventOut,"event-bus.png"),fullPage:true});
  await go("configuration");
  await page.getByRole("button",{name:"عملیات",exact:true}).click();
  await page.getByRole("button",{name:"تعریف یا ویرایش قابلیت",exact:true}).click();
  await page.getByLabel("کد محصول",{exact:true}).fill("erp");
  await page.getByLabel("کلید",{exact:true}).fill("new-layout");
  await page.getByLabel("فعال",{exact:true}).selectOption("true");
  await page.getByLabel("درصد انتشار (۰ تا ۱۰۰)",{exact:true}).fill("100");
  await page.getByRole("button",{name:"ثبت درخواست"}).click();
  await page.getByText("عملیات با موفقیت انجام شد.").waitFor();
  const configRoot="configuration/products/erp/environments/sandbox";
  const configFlags=await api("GET",configRoot+"/flags");
  assert.equal(configFlags.status,200);assert.equal(configFlags.data.items[0].key,"new-layout");assert.equal(configFlags.data.items[0].enabled,true);
  const preview=await api("POST",configRoot+"/flags/new-layout/preview",{subjectRef:"portal-fixture",channel:"web",clientVersion:"1.0.0"});
  assert.equal(preview.status,201);assert.equal(preview.data.enabled,true);
  const setting=await api("POST",configRoot+"/settings/page-size/revisions",{expectedVersion:0,idempotencyKey:"portal-setting",type:"integer",value:25,enabled:true});
  assert.equal(setting.status,201);
  await page.getByRole("button",{name:"نمایش و جست‌وجو",exact:true}).click();
  await page.getByRole("button",{name:"قابلیت‌ها",exact:true}).click();
  await page.getByLabel("کد محصول",{exact:true}).fill("erp");
  await page.getByRole("button",{name:"نمایش",exact:true}).click();
  await page.getByText("new-layout",{exact:true}).waitFor();
  const configOut=resolve(process.env.WCP_BROWSER_ARTIFACTS??temp);
  mkdirSync(configOut,{recursive:true});
  await page.screenshot({path:join(configOut,"configuration.png"),fullPage:true});
  await page.getByRole("button",{name:"وضعیت ارسال رویداد تغییرات",exact:true}).click();
  await page.getByLabel("کد محصول",{exact:true}).fill("erp");
  await page.getByRole("button",{name:"نمایش",exact:true}).click();
  await page.getByText("مسیر ارسال غیرفعال",{exact:true}).waitFor();
  assert.equal(await page.getByRole("region",{name:"خلاصه وضعیت ارسال"}).locator("article").count(),4);
  await page.screenshot({path:join(configOut,"configuration-changes.png"),fullPage:true});
  await go("ticketing");
  await page.getByRole("button", { name: "عملیات", exact: true }).click();
  await page.getByLabel("عنوان", { exact: true }).fill("تیکت واقعی تست");
  await page.getByLabel("شرح", { exact: true }).fill("تست ارتباط پنل و سرویس");
  await page.getByRole("button", { name: "ثبت درخواست" }).click();
  await page.getByText("عملیات با موفقیت انجام شد.").waitFor();
  await page
    .getByRole("button", { name: "نمایش و جست‌وجو", exact: true })
    .click();
  await page.getByText("تیکت واقعی تست", { exact: true }).waitFor();
  const sess = await page.evaluate(() =>
    fetch("/bff/session").then((r) => r.json()),
  );
  assert.equal(Object.keys(sess.session.connected).length, 10);
  assert.ok(!JSON.stringify(sess).includes("access_token"));
  // Only the explicit presentation preference record may persist; no identity
  // token, credential, or tenant scope storage is permitted.
  const storedPrefs=await page.evaluate(()=>Object.fromEntries(Object.keys(localStorage).map(k=>[k,JSON.parse(localStorage.getItem(k))])));
  assert.deepEqual(storedPrefs,{"wcp-ui-appearance":{theme:"dark",palette:"teal",density:"comfortable"}});
  assert.ok(
    (await context.cookies(origin)).find((c) => c.name === "wcp.sid").httpOnly,
  );
  // Foreign origins, unknown routes, and live ACL revoke fail closed.
  assert.equal(
    (
      await page.request.post(origin + "/bff/api/ticketing/tickets", {
        headers: { origin: "https://untrusted.invalid" },
        data: {},
      })
    ).status(),
    403,
  );
  assert.equal((await api("GET", "ticketing/../../health/live")).status, 404);
  await db.query(
    "DELETE FROM role_permissions WHERE application_id=$1 AND code=$2",
    [tenants[0].services.ticketing.clientId, "ticketing.read"],
  );
  assert.equal((await api("GET", "ticketing/tickets")).status, 403);
  await page.goto(origin + "/#/overview");
  await page
    .getByRole("heading", { name: "خوش آمدید، مدیر آزمایشی" })
    .waitFor();
  const out = resolve(process.env.WCP_BROWSER_ARTIFACTS ?? temp);
  mkdirSync(out, { recursive: true });
  await page.screenshot({ path: join(out, "dashboard.png"), fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
  );
  await page.getByRole("button", { name: "باز کردن منو" }).click();
  await page.getByRole("link", { name: "پشتیبانی", exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelector(".sidebar").getBoundingClientRect().left >=
      window.innerWidth - 1,
  );
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
    true,
  );
  await page.screenshot({ path: join(out, "mobile.png"), fullPage: true });
  // Explicit tenant switch requires new credentials, drops all old resource sessions.
  await page.getByLabel("سازمان", { exact: true }).selectOption(other);
  await page.goto(origin + "/#/notification");
  await page.getByRole("link", { name: "اتصال با Imbria" }).click();
  await page
    .getByLabel("نام کاربری، ایمیل یا شماره موبایل")
    .fill("portal-user");
  await page.getByLabel("رمز عبور", { exact: true }).fill(password);
  await page.getByRole("button", { name: "ورود", exact: true }).click();
  await page.getByRole("button", { name: "تأیید و ادامه" }).click();
  await page.waitForURL(origin + "/#/notification");
  const next = await page.evaluate(() =>
    fetch("/bff/session").then((r) => r.json()),
  );
  assert.equal(next.session.tenant, other);
  assert.deepEqual(Object.keys(next.session.connected), ["notification"]);
  assert.deepEqual((await api("GET", "notification/templates")).data, []);
  assert.equal((await api("GET", "ticketing/tickets")).status, 401);
  await page.getByRole("button", { name: "خروج از پنل" }).click();
  await page
    .getByRole("heading", { name: "زیرساخت یکپارچه، مدیریت مستقل" })
    .waitFor();
  assert.equal((await api("GET", "notification/templates")).status, 401);
  assert.deepEqual(errors, []);
  const express = (await import("express")).default;
  const story = express();
  story.use(express.static(resolve("storybook-static")));
  storyServer = story.listen(0, "127.0.0.1");
  await new Promise((r) => storyServer.once("listening", r));
  const storyPage = await context.newPage();
  await storyPage.goto(
    "http://127.0.0.1:" +
      storyServer.address().port +
      "/iframe.html?id=coreplatform-foundation--rtl&viewMode=story",
  );
  await storyPage.locator("wcp-card").waitFor();
  assert.equal(
    await storyPage
      .locator("wcp-button[disabled]")
      .locator("button")
      .isDisabled(),
    true,
  );
  await storyPage.getByRole("button", { name: "ذخیره" }).focus();
  assert.equal(
    await storyPage
      .getByRole("button", { name: "ذخیره" })
      .evaluate((el) => el.matches(":focus")),
    true,
  );
  await storyPage.close();
  console.log(
    "Real Chromium portal: ten independent Imbria resource sessions, actual service writes, RTL desktop/mobile, tenant switch, CSRF, revocation and logout passed.",
  );
  }
} finally {
  await browser?.close();
  if (server) await new Promise((r) => server.close(r));
  if (stub) await new Promise((r) => stub.close(r));
  if (storyServer) await new Promise((r) => storyServer.close(r));
  for (const app of apps.reverse()) await app.close();
  await iam?.close();
  for (const name of nativeDbs.reverse()) await nativeAdmin.query("DROP DATABASE " + name);
  await nativeAdmin?.end();
  rmSync(temp, { recursive: true, force: true });
}
