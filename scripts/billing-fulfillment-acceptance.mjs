// Actual local cross-repository acceptance. All credentials/data are generated
// fixtures; never point the test at an existing identity or billing database.
import assert from "node:assert/strict";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Pool } from "pg";
import { createService, Database as CoreDb } from "../dist/packages/runtime/src/index.js";
import { createFulfillmentDispatcher } from "../dist/services/billing/src/fulfillment-outbox.js";
import { service as billing } from "../dist/services/billing/src/index.js";
import { service as payment } from "../dist/services/payment/src/index.js";

const temp=mkdtempSync(join(tmpdir(),"wcp-billing-fulfillment-"));
const central="http://127.0.0.1:18094";
const root=resolve(process.env.IMBRIA_REPO_DIR??"../iam-lifecycle");
const load=path=>import(pathToFileURL(join(root,"apps/api/dist",path)).href);
const native=process.env.WCP_TEST_NATIVE_POSTGRES==="1";
let admin, iam, core, pay, worker;
const allocated=[];
async function disposableDb(label) {
  if(!native) return undefined;
  const u=new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL??"");
  if(!["localhost","127.0.0.1","[::1]"].includes(u.hostname)||u.pathname!=="/postgres"||u.username!=="wcp_ci")
    throw Error("Native acceptance requires isolated loopback wcp_ci/postgres");
  admin??=new Pool({connectionString:u.href});
  const name="wcp_bill_"+label+"_"+randomBytes(8).toString("hex")+"_ci";
  await admin.query("CREATE DATABASE "+name);
  allocated.push(name);
  u.pathname="/"+name;
  return u.href;
}
async function browserLogin(client,identifier,password) {
  const cookies=new Map();
  async function browser(path,options={}) {
    const headers={...(options.headers??{})};
    if(cookies.size)headers.Cookie=[...cookies].map(([k,v])=>k+"="+v).join("; ");
    const res=await fetch(new URL(path,central),{...options,headers,redirect:"manual",signal:AbortSignal.timeout(10000)});
    for(const c of res.headers.getSetCookie()) {
      const pair=c.split(";")[0], i=pair.indexOf("=");
      if(pair.slice(i+1)==="")cookies.delete(pair.slice(0,i));else cookies.set(pair.slice(0,i),pair.slice(i+1));
    }
    return res;
  }
  const callback=central+(client==="imbria-console"?"/console":client==="imbria-developer"?"/developer":"/"+client)+"/callback";
  const verifier=randomBytes(32).toString("base64url"), state=randomUUID();
  let r=await browser("/oidc/auth?"+new URLSearchParams({
    client_id:client,redirect_uri:callback,response_type:"code",scope:"openid profile",
    state,nonce:randomUUID(),code_challenge:createHash("sha256").update(verifier).digest("base64url"),
    code_challenge_method:"S256",
  }));
  for(let i=0;i<12;i++){
    const location=r.headers.get("location");
    assert.ok(location,"Expected OIDC redirect, status "+r.status);
    const u=new URL(location,central);
    if(u.href.startsWith(callback)){
      assert.equal(u.searchParams.get("state"),state);
      assert.ok(u.searchParams.get("code"),u.searchParams.get("error_description"));
      const t=await browser("/oidc/token",{method:"POST",headers:{"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"authorization_code",code:u.searchParams.get("code"),code_verifier:verifier,redirect_uri:callback,client_id:client})});
      assert.equal(t.status,200,await t.clone().text());
      return (await t.json()).access_token;
    }
    if(u.pathname.startsWith("/interaction/")){
      const d=await browser(u.pathname+"/details");
      assert.equal(d.status,200);
      const {prompt}=await d.json();
      const next=await browser(u.pathname+(prompt==="login"?"/password":"/consent"),{
        method:"POST",headers:{origin:central,"content-type":"application/json"},
        body:JSON.stringify(prompt==="login"?{identifier,password}:{accept:true}),
      });
      assert.equal(next.status,201,await next.clone().text());
      const b=await next.json();
      assert.ok(b.redirect,"Unexpected MFA prompt in generated test fixture");
      r=await browser(b.redirect);
    }else r=await browser(u.href);
  }
  throw Error("OIDC redirect limit");
}
async function json(url,token,method="GET",body,resource){
  const r=await fetch(url,{method,headers:{authorization:"Bearer "+token,
    ...(resource?{"x-imbria-resource":resource}:{}),
    ...(body===undefined?{}:{origin:central,"content-type":"application/json"}),
  },body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(10000)});
  return {status:r.status,data:await r.json()};
}
function good(r,status=201){assert.equal(r.status,status,JSON.stringify(r.data));return r.data;}
async function machineToken(m,scope){
  const r=await fetch(central+"/oidc/token",{method:"POST",headers:{
    authorization:"Basic "+Buffer.from(m.clientId+":"+m.clientSecret).toString("base64"),
    "content-type":"application/x-www-form-urlencoded",
  },body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+m.resource,scope}),redirect:"error"});
  assert.equal(r.status,200,await r.clone().text());
  return (await r.json()).access_token;
}
try{
  const iamDbUrl=await disposableDb("iam"), billingDbUrl=await disposableDb("billing"), payDbUrl=await disposableDb("payment");
  for(const name of ["DATABASE_URL","IMBRIA_REDIS_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","KAVENEGAR_API_KEY","SMTP_PASSWORD","IMBRIA_INSTANCE_ID","IMBRIA_SMS_DISPATCH_URL","IMBRIA_SMS_DISPATCH_TOKEN","IMBRIA_SMS_DISPATCH_TEST","IMBRIA_SANDBOX_TLS"])
    delete process.env[name];
  Object.assign(process.env,{
    PUBLIC_ORIGIN:central,IAM_TEST_DB:"memory",IAM_SECRETS_FILE:join(temp,"secrets.json"),
    OTP_MODE:"sandbox",EMAIL_MODE:"sandbox",CAPTCHA_MODE:"disabled",NODE_ENV:"test",IMBRIA_DATA_PLANE:"shared",
  });
  if(iamDbUrl)process.env.DATABASE_URL=iamDbUrl;
  const {provisionSecrets}=await load("platform/config.js");provisionSecrets();
  const {createApp}=await load("main.js"), {Database}=await load("platform/db.js");
  const {hashPassword}=await load("identity/service.js"), {createClientSecret}=await load("protocol/client-policy.js");
  iam=await createApp();
  await iam.listen(18094,"127.0.0.1");
  const db=iam.get(Database);
  const seller=randomUUID(), buyer=randomUUID(), strange=randomUUID();
  const operator=randomUUID(), vendor=randomUUID(), user=randomUUID(), unprivileged=randomUUID();
  const pass=randomBytes(24).toString("base64url"),hash=await hashPassword(pass);
  for(const [id,slug] of [[seller,"billing-seller"],[buyer,"billing-buyer"],[strange,"billing-foreign"]])
    await db.query("INSERT INTO organizations(id,slug,name) VALUES($1,$2,$2)",[id,slug]);
  for(const [id,username,isAdmin] of [[operator,"bill-operator",true],[vendor,"bill-vendor",false],[user,"bill-user",false],[unprivileged,"bill-no-role",false]])
    await db.query("INSERT INTO identities(id,email,username,name,password_hash,platform_admin) VALUES($1,$2,$3,$3,$4,$5)",[id,username+"@example.invalid",username,hash,isAdmin]);
  for(const [org,id,isAdmin] of [[seller,vendor,true],[buyer,user,true],[buyer,unprivileged,false]])
    await db.query("INSERT INTO memberships(organization_id,identity_id,org_admin) VALUES($1,$2,$3)",[org,id,isAdmin]);
  const catalog="billing-vendor-catalog", products=["billing-erp","billing-warehouse"];
  for(const [app,org] of [[catalog,seller],...products.map(p=>[p,buyer])]){
    await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris) VALUES($1,$2,$1,$3,'[]')",[app,org,JSON.stringify([central+"/"+app+"/callback"])]);
  }
  for(const app of products){
    const role=randomUUID();
    await db.query("INSERT INTO roles(id,application_id,name) VALUES($1,$2,'test-role')",[role,app]);
    for(const code of ["accounting.read","warehouse.read"]){
      await db.query("INSERT INTO permissions(application_id,code) VALUES($1,$2)",[app,code]);
      await db.query("INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",[role,app,code]);
    }
    await db.query("INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",[user,role]);
  }
  async function machine(name,org,scopes){
    const resource=name+"-resource",clientId=name+"-machine";
    const rs=createClientSecret(resource),ms=createClientSecret(clientId);
    await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,$3,'[]','confidential',$4)",[resource,org,JSON.stringify([central+"/"+resource+"/callback"]),rs.ciphertext]);
    for(const code of scopes)await db.query("INSERT INTO permissions(application_id,code) VALUES($1,$2)",[resource,code]);
    await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes,platform_managed) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5,$6)",[clientId,org,ms.ciphertext,resource,JSON.stringify(scopes),scopes.includes("entitlement.fulfill")]);
    return {organizationId:org,resource,clientId,clientSecret:ms.secret};
  }
  const billingMachine=await machine("billing-api",seller,["billing.write","billing.read","billing.usage.write"]);
  const paymentMachine=await machine("billing-payment",seller,["payment.write","payment.sandbox.settle"]);
  const fulfiller=await machine("billing-fulfiller",seller,["entitlement.fulfill"]);
  const foreign=await machine("billing-foreign",strange,["entitlement.fulfill"]);
  const sameSellerWrongClient=await machine("billing-wrong-client",seller,["entitlement.fulfill"]);

  core=await createService(billing,{issuer:central+"/oidc",resources:{[billingMachine.resource]:seller},dataDir:"memory://",databaseUrl:billingDbUrl});
  pay=await createService(payment,{issuer:central+"/oidc",resources:{[paymentMachine.resource]:seller},dataDir:"memory://",databaseUrl:payDbUrl});
  await core.listen(0,"127.0.0.1");await pay.listen(0,"127.0.0.1");
  const bUrl=await core.getUrl()+"/api/v1/billing", pUrl=await pay.getUrl()+"/api/v1/payment";
  const billingToken=await machineToken(billingMachine,"billing.write billing.read billing.usage.write");
  const payToken=await machineToken(paymentMachine,"payment.write payment.sandbox.settle");
  const relayToken=await machineToken(fulfiller,"entitlement.fulfill");
  const foreignToken=await machineToken(foreign,"entitlement.fulfill");
  const wrongClientToken=await machineToken(sameSellerWrongClient,"entitlement.fulfill");
  const operatorToken=await browserLogin("imbria-console","bill-operator",pass);
  const developerToken=await browserLogin("imbria-developer","bill-vendor",pass);
  const customerToken=await browserLogin(products[0],"bill-user",pass);
  const noRoleToken=await browserLogin(products[0],"bill-no-role",pass);
  const secondProductToken=await browserLogin(products[1],"bill-user",pass);
  const makePlan=(code,price)=>json(bUrl+"/plans",billingToken,"POST",{code,name:code,version:1,price,currency:"IRR",periodDays:1,quotas:{"api.calls":"100","members":"5"}},billingMachine.resource);
  const free=good(await makePlan("free-plan","0")), paid=good(await makePlan("paid-plan","500"));
  const catalogPlan=good(await json(central+`/api/v1/developer/organizations/${seller}/applications/${catalog}/product-plans`,developerToken,"POST",{
    code:"free-accounting",name:"Free Accounting",priceMinor:0,currency:"IRR",billingInterval:"monthly",
    modules:[{code:"accounting",name:"Accounting"}],enabled:true,
  }));
  // The unlicensed module must exist in the catalog before policy mapping.
  good(await json(central+`/api/v1/developer/organizations/${seller}/applications/${catalog}/product-plans`,developerToken,"POST",{
    code:"paid-warehouse",name:"Paid Warehouse",priceMinor:500,currency:"IRR",billingInterval:"monthly",
    modules:[{code:"warehouse",name:"Warehouse"}],enabled:true,
  }));
  const buyerRef=app=>"buyer:"+buyer+":"+app;
  const grantRoot=app=>central+`/api/v1/entitlement-admin/organizations/${buyer}/applications/${app}`;
  function binding(planId=free.id){return{
    billingOrganizationId:seller,billingResource:fulfiller.resource,billingClientId:fulfiller.clientId,
    billingPlanId:planId,planId:catalogPlan.id,planVersion:1,periodDays:1,
  };}
  const decide=(permission,token=customerToken)=>json(central+"/api/v1/access/check",token,"POST",{permission});
  for(const app of products){
    good(await json(grantRoot(app)+"/policy",operatorToken,"POST",{catalogApplicationId:catalog,expectedVersion:0,mappings:[
      {permission:"accounting.read",module:"accounting"},{permission:"warehouse.read",module:"warehouse"},
    ]}));
    assert.equal((await json(grantRoot(app)+"/billing-bindings",developerToken,"POST",binding())).status,403);
    assert.ok(good(await json(grantRoot(app)+"/billing-bindings",operatorToken,"POST",binding())).id);
  }
  assert.equal(good(await decide("accounting.read")).allowed,false);
  assert.equal(good(await decide("accounting.read")).aclAllowed,true);
  const start=new Date(Date.now()-1.5*86400000).toISOString();
  const subscribe=(app,planId,key,startsAt)=>json(bUrl+"/subscriptions",billingToken,"POST",{
    customerRef:buyerRef(app),planId,idempotencyKey:key,startsAt,
  },billingMachine.resource);
  const expired=good(await subscribe(products[0],free.id,"expired",start));
  const status=async id=>good(await json(bUrl+`/subscriptions/${id}/fulfillment`,billingToken,"GET",undefined,billingMachine.resource),200);
  const targetConfig={issuer:central+"/oidc",tenants:[fulfiller]};
  const dispatcher=createFulfillmentDispatcher(core.get(CoreDb),targetConfig);
  async function dispatchAndWait(subscriptionId){
    if(!native) {assert.equal(await dispatcher.tick(),1);return status(subscriptionId);}
    worker=spawn(process.execPath,["dist/scripts/billing-fulfillment-worker.js"],{
      cwd:process.cwd(),env:{...process.env,DATABASE_URL:billingDbUrl,IMBRIA_ISSUER:targetConfig.issuer,WCP_BILLING_FULFILLMENT_TARGETS:JSON.stringify(targetConfig.tenants)},
      stdio:["ignore","ignore","inherit"],
    });
    try{
      for(let i=0;i<120;i++){
        const s=await status(subscriptionId);
        if(["delivered","dead"].includes(s.state))return s;
        if(worker.exitCode!==null)throw Error("Worker exited prematurely");
        await new Promise(resolve=>setTimeout(resolve,250));
      }
      throw Error("Native fulfillment worker timed out");
    }finally{
      if(worker.exitCode===null){worker.kill("SIGTERM");await once(worker,"exit");}
      worker=undefined;
    }
  }
  const e=await dispatchAndWait(expired.subscription.id);
  assert.equal(e.state,"delivered",JSON.stringify(e));
  // Existing access token never gets an expired period's permission.
  assert.equal(good(await decide("accounting.read")).allowed,false);
  const fresh=good(await subscribe(products[0],free.id,"renewal",expired.subscription.endsAt));
  assert.equal(fresh.invoice.paymentVerified,false);
  const f=await dispatchAndWait(fresh.subscription.id);
  assert.equal(f.state,"delivered",JSON.stringify(f));
  assert.equal(good(await decide("accounting.read")).allowed,true);
  assert.equal(good(await decide("warehouse.read")).aclAllowed,true);
  assert.equal(good(await decide("warehouse.read")).planAllowed,false);
  assert.equal(good(await decide("warehouse.read")).allowed,false);
  assert.equal(good(await decide("accounting.read",noRoleToken)).planAllowed,true);
  assert.equal(good(await decide("accounting.read",noRoleToken)).aclAllowed,false);
  assert.equal(good(await decide("accounting.read",noRoleToken)).allowed,false);
  assert.equal(good(await decide("accounting.read",secondProductToken)).allowed,false);

  const otherProduct=good(await subscribe(products[1],free.id,"other-product",fresh.subscription.startsAt));
  assert.equal((await dispatchAndWait(otherProduct.subscription.id)).state,"delivered");
  assert.equal(good(await decide("accounting.read",secondProductToken)).allowed,true);
  const cmd={subscriptionId:fresh.subscription.id,billingPlanId:free.id,customerRef:buyerRef(products[0]),startsAt:fresh.subscription.startsAt,endsAt:fresh.subscription.endsAt,amount:"0",currency:"IRR"};
  const receive=(token,m,body=cmd)=>json(central+"/api/v1/billing-fulfillment",token,"POST",body,m.resource);
  // An acknowledged or lost-ACK delivery may safely repeat the same receipt.
  const retries=await Promise.all([receive(relayToken,fulfiller),receive(relayToken,fulfiller)]);
  for(const r of retries)assert.equal(good(r).id,f.entitlementId);
  assert.ok([403,404].includes((await receive(foreignToken,foreign)).status));
  assert.ok([403,404].includes((await receive(wrongClientToken,sameSellerWrongClient)).status));
  assert.ok([400,409].includes((await receive(relayToken,fulfiller,{...cmd,currency:"USD"})).status));
  assert.ok([400,409].includes((await receive(relayToken,fulfiller,{...cmd,amount:"500"})).status));

  // A payment hub sandbox success does not activate a positive-price billing invoice.
  const payable=good(await subscribe(products[0],paid.id,"payable",fresh.subscription.endsAt));
  const intent=good(await json(pUrl+"/intents",payToken,"POST",{idempotencyKey:"sandbox-payment",amount:payable.invoice.amount,currency:"IRR",reference:payable.invoice.id},paymentMachine.resource));
  const settlement=good(await json(pUrl+`/intents/${intent.id}/sandbox-settlement`,payToken,"POST",{idempotencyKey:"sandbox-settle",outcome:"succeeded"},paymentMachine.resource));
  assert.equal(settlement.mode,"sandbox");
  assert.equal((await status(payable.subscription.id)).state,"payment_pending");
  assert.equal(await dispatcher.tick(),0);
  assert.equal((await json(bUrl+`/subscriptions/${payable.subscription.id}/usage`,billingToken,"POST",{idempotencyKey:"paid-usage",metric:"api.calls",quantity:"1"},billingMachine.resource)).status,409);
  assert.ok([400,403,404,409].includes((await receive(relayToken,fulfiller,{...cmd,subscriptionId:payable.subscription.id,billingPlanId:paid.id,startsAt:payable.subscription.startsAt,endsAt:payable.subscription.endsAt})).status));

  // Revocation is authoritative even when the fulfillment receipt replays.
  good(await json(grantRoot(products[0])+"/subscriptions/"+f.entitlementId+"/revoke",operatorToken,"POST",{}));
  assert.equal(good(await decide("accounting.read")).allowed,false);
  assert.equal(good(await receive(relayToken,fulfiller)).id,f.entitlementId);
  assert.equal(good(await decide("accounting.read")).allowed,false);
  assert.equal(good(await decide("accounting.read",secondProductToken)).allowed,true);
  assert.equal((await db.query("SELECT count(*)::text AS count FROM business_plan_subscriptions"))[0].count,"3");
  console.log("Billing → actual Imbria verified: expired + renewal with pre-issued token, two product keys, ACL intersection, receipt replay, revocation, tenant/client and sandbox payment refusal; "+(native?"separate native PostgreSQL databases + worker process":"isolated PGlite stores"));
}finally{
  if(worker&&worker.exitCode===null){worker.kill("SIGTERM");await once(worker,"exit");}
  await pay?.close();await core?.close();await iam?.close();
  for(const name of allocated.reverse())await admin.query("DROP DATABASE "+name);
  await admin?.end();
  rmSync(temp,{recursive:true,force:true});
}
