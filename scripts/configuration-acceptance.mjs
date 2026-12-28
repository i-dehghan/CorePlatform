// Actual local Imbria + independent Configuration API on separate disposable
// native PostgreSQL databases. No provider, production or real user data.
import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash } from "node:crypto";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve,join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Pool } from "pg";
import { CorePlatformClient,CorePlatformError,ConfigurationClient } from "../dist/packages/sdk/src/index.js";
if(process.env.WCP_TEST_NATIVE_POSTGRES!=="1")throw Error("Configuration acceptance requires disposable native PostgreSQL");
const adminUrl=new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL??"");
if(!["127.0.0.1","localhost","[::1]"].includes(adminUrl.hostname)||adminUrl.pathname!=="/postgres"||adminUrl.username!=="wcp_ci")
 throw Error("Use isolated loopback wcp_ci/postgres only");
const admin=new Pool({connectionString:adminUrl.href}),allocated=[];
const temp=mkdtempSync(join(tmpdir(),"wcp-config-")),central="http://127.0.0.1:18104",origin="http://127.0.0.1:18105";
const root=resolve(process.env.IMBRIA_REPO_DIR??"../IAM"), load=path=>import(pathToFileURL(join(root,"apps/api/dist",path)).href);
const tenant=randomUUID(),foreign=randomUUID();
let iam,api;
async function disposableDb(label){
 const name="wcp_config_"+label+"_"+randomBytes(8).toString("hex")+"_ci";
 await admin.query("CREATE DATABASE "+name);allocated.push(name);
 const u=new URL(adminUrl);u.pathname="/"+name;return u.href;
}
async function stop(c){if(c&&c.exitCode===null&&c.signalCode===null){c.kill("SIGTERM");await once(c,"exit");}}
async function ready(){
 for(let i=0;i<120;i++){
  if(api.exitCode!==null)throw Error("Configuration API exited");
  try{const r=await fetch(origin+"/health/ready");if(r.ok){assert.equal((await r.json()).service,"configuration");return;}}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw Error("Configuration API readiness timeout");
}
async function machineToken(m,permissions){
 const r=await fetch(central+"/oidc/token",{method:"POST",headers:{authorization:"Basic "+Buffer.from(m.clientId+":"+m.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+m.resource,scope:permissions.join(" ")}),redirect:"error"});
 assert.equal(r.status,200,await r.clone().text());return(await r.json()).access_token;
}
async function userToken(resource,secret,password){
 const cookies=new Map(),callback=central+"/test/callback",verifier=randomBytes(32).toString("base64url"),state=randomUUID();
 const browser=async(path,opts={})=>{
  const headers={...(opts.headers??{})};
  if(cookies.size)headers.Cookie=[...cookies].map(([k,v])=>k+"="+v).join("; ");
  const r=await fetch(new URL(path,central),{...opts,headers,redirect:"manual",signal:AbortSignal.timeout(10000)});
  for(const c of r.headers.getSetCookie()){const pair=c.split(";")[0],i=pair.indexOf("=");cookies.set(pair.slice(0,i),pair.slice(i+1));}
  return r;
 };
 let r=await browser("/oidc/auth?"+new URLSearchParams({
  client_id:resource,redirect_uri:callback,response_type:"code",scope:"openid profile",
  state,nonce:randomUUID(),code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256",
 }));
 for(let i=0;i<12;i++){
  const loc=r.headers.get("location");assert.ok(loc,"Expected OIDC redirect");
  const u=new URL(loc,central);
  if(u.href.startsWith(callback)){
   assert.equal(u.searchParams.get("state"),state);
   const t=await browser("/oidc/token",{method:"POST",headers:{
    authorization:"Basic "+Buffer.from(resource+":"+secret).toString("base64"),"content-type":"application/x-www-form-urlencoded",
   },body:new URLSearchParams({grant_type:"authorization_code",code:u.searchParams.get("code"),code_verifier:verifier,redirect_uri:callback})});
   assert.equal(t.status,200,await t.clone().text());return(await t.json()).access_token;
  }
  if(u.pathname.startsWith("/interaction/")){
   const d=await browser(u.pathname+"/details");assert.equal(d.status,200);
   const login=(await d.json()).prompt==="login";
   const n=await browser(u.pathname+(login?"/password":"/consent"),{method:"POST",headers:{origin:central,"content-type":"application/json"},body:JSON.stringify(login?{identifier:"configuration-fixture",password}:{accept:true})});
   assert.equal(n.status,201,await n.clone().text());r=await browser((await n.json()).redirect);
  }else r=await browser(u.href);
 }
 throw Error("OIDC redirect limit");
}
function sdk(resource,token){return new ConfigurationClient(new CorePlatformClient({baseUrl:origin+"/",resource,token:async()=>token,allowLoopbackHttp:true}));}
const denied=async(fn,status)=>assert.rejects(fn,e=>e instanceof CorePlatformError&&(status.includes(e.status)));
try{
 const identityUrl=await disposableDb("identity"),configUrl=await disposableDb("values");
 for(const name of ["DATABASE_URL","IMBRIA_REDIS_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","KAVENEGAR_API_KEY","SMTP_PASSWORD","IMBRIA_INSTANCE_ID","IMBRIA_SANDBOX_TLS","IMBRIA_SMS_DISPATCH_URL","IMBRIA_SMS_DISPATCH_TOKEN","IMBRIA_SMS_DISPATCH_TEST"])delete process.env[name];
 Object.assign(process.env,{PUBLIC_ORIGIN:central,DATABASE_URL:identityUrl,IAM_TEST_DB:"memory",IAM_SECRETS_FILE:join(temp,"secrets.json"),NODE_ENV:"test",OTP_MODE:"sandbox",EMAIL_MODE:"sandbox",CAPTCHA_MODE:"disabled",IMBRIA_DATA_PLANE:"shared"});
 const {provisionSecrets}=await load("platform/config.js");provisionSecrets();
 const {createApp}=await load("main.js"),{Database}=await load("platform/db.js"),{createClientSecret}=await load("protocol/client-policy.js"),{hashPassword}=await load("identity/service.js");
 iam=await createApp();await iam.listen(18104,"127.0.0.1");const db=iam.get(Database);
 for(const [id,slug] of [[tenant,"configuration-tenant"],[foreign,"configuration-foreign"]])await db.query("INSERT INTO organizations(id,slug,name) VALUES($1,$2,$2)",[id,slug]);
 const adminPerm=["configuration.read","configuration.manage","configuration.rollback"],productPerm=["configuration.evaluate","configuration.consume"];
 async function resource(name,org,permissions){
  const rs=createClientSecret(name);
  await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,$3,'[]','confidential',$4)",[name,org,JSON.stringify([central+"/test/callback"]),rs.ciphertext]);
  for(const p of permissions)await db.query("INSERT INTO permissions(application_id,code) VALUES($1,$2)",[name,p]);
  return{name,org,secret:rs.secret};
 }
 async function machine(name,target,permissions){
  const ms=createClientSecret(name);
  await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",[name,target.org,ms.ciphertext,target.name,JSON.stringify(permissions)]);
  return{clientId:name,resource:target.name,secret:ms.secret,org:target.org};
 }
 const control=await resource("configuration-control",tenant,adminPerm);
 const dev=await resource("configuration-erp-dev",tenant,productPerm);
 const sandbox=await resource("configuration-erp-sandbox",tenant,[...productPerm,"orders.approve"]);
 const prod=await resource("configuration-erp-production",tenant,productPerm);
 const warehouse=await resource("configuration-warehouse-sandbox",tenant,productPerm);
 const alien=await resource("configuration-foreign-sandbox",foreign,productPerm);
 const rebound=await resource("configuration-rebound",tenant,productPerm);
 const operatorMachine=await machine("configuration-operator",control,adminPerm);
 const devMachine=await machine("configuration-dev",dev,productPerm),sandboxMachine=await machine("configuration-sandbox",sandbox,productPerm);
 const prodMachine=await machine("configuration-production",prod,productPerm),warehouseMachine=await machine("configuration-warehouse",warehouse,productPerm);
 const alienMachine=await machine("configuration-foreign-machine",alien,productPerm),reboundMachine=await machine("configuration-rebound-machine",rebound,productPerm);
 const subject=randomUUID(),role=randomUUID(),password=randomBytes(24).toString("base64url");
 await db.query("INSERT INTO identities(id,email,username,name,password_hash) VALUES($1,'configuration-fixture@example.invalid','configuration-fixture','Fixture',$2)",[subject,await hashPassword(password)]);
 await db.query("INSERT INTO memberships(organization_id,identity_id) VALUES($1,$2)",[tenant,subject]);
 await db.query("INSERT INTO roles(id,application_id,name) VALUES($1,$2,'config-reader')",[role,sandbox.name]);
 for(const p of productPerm)await db.query("INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",[role,sandbox.name,p]);
 await db.query("INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",[subject,role]);
 const opToken=await machineToken(operatorMachine,adminPerm),devToken=await machineToken(devMachine,productPerm),
  sandboxToken=await machineToken(sandboxMachine,productPerm),prodToken=await machineToken(prodMachine,productPerm),
  warehouseToken=await machineToken(warehouseMachine,productPerm),alienToken=await machineToken(alienMachine,productPerm),
  reboundToken=await machineToken(reboundMachine,productPerm),uToken=await userToken(sandbox.name,sandbox.secret,password);
 const scopes=[
  {organizationId:tenant,product:"erp",environment:"dev",resource:dev.name},
  {organizationId:tenant,product:"erp",environment:"sandbox",resource:sandbox.name},
  {organizationId:tenant,product:"erp",environment:"production",resource:prod.name},
  {organizationId:tenant,product:"warehouse",environment:"sandbox",resource:warehouse.name},
  {organizationId:foreign,product:"erp",environment:"sandbox",resource:alien.name},
 ];
 const resources=Object.fromEntries([control,dev,sandbox,prod,warehouse,alien,rebound].map(r=>[r.name,r.org]));
 const apiEnv={...process.env,DATABASE_URL:configUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify(resources),PORT:"18105",HOST:"127.0.0.1",WCP_CONFIG_PRODUCTS:JSON.stringify(scopes)};
 const start=(env=apiEnv)=>spawn(process.execPath,["dist/scripts/start.js","configuration"],{env,stdio:["ignore","ignore","inherit"]});
 api=start();await ready();
 const manager=sdk(control.name,opToken),d=sdk(dev.name,devToken),s=sdk(sandbox.name,sandboxToken),pr=sdk(prod.name,prodToken),w=sdk(warehouse.name,warehouseToken),other=sdk(alien.name,alienToken),user=sdk(sandbox.name,uToken);
 assert.equal((await manager.products()).items.length,4);
 await denied(()=>s.products(),[403]);
 assert.equal(await s.isEnabled("erp","sandbox","orders-approve-ui",{subjectRef:"person-fixture"}),false);
 const first={expectedVersion:0,idempotencyKey:"first",enabled:true,rolloutPercent:100,allowlist:["person-fixture",subject],channels:["web"],minClientVersion:"2.0.0"};
 const created=await manager.setFlag("erp","sandbox","orders-approve-ui",first);assert.equal(created.version,1);
 assert.deepEqual(await manager.setFlag("erp","sandbox","orders-approve-ui",first),created);
 const ctx={subjectRef:"person-fixture",channel:"web",clientVersion:"2.1.0"};
 assert.equal(await s.isEnabled("erp","sandbox","orders-approve-ui",ctx),true);
 assert.equal(await user.isEnabled("erp","sandbox","orders-approve-ui",{channel:"web",clientVersion:"2.1.0"}),true);
 assert.equal(await user.isEnabled("erp","sandbox","orders-approve-ui",ctx),false,"a user may not spoof subject");
 await denied(()=>d.evaluate("erp","sandbox","orders-approve-ui",ctx),[403]);
 await denied(()=>w.evaluate("erp","sandbox","orders-approve-ui",ctx),[403]);
 assert.equal(await other.isEnabled("erp","sandbox","orders-approve-ui",ctx),false);
 const wrong=sdk(sandbox.name,devToken);await denied(()=>wrong.evaluate("erp","sandbox","orders-approve-ui",ctx),[403]);
 const access=await fetch(central+"/api/v1/access/check",{method:"POST",headers:{authorization:"Bearer "+uToken,"content-type":"application/json"},body:JSON.stringify({permission:"orders.approve"})});
 assert.equal(access.status,201,await access.clone().text());const decision=await access.json();assert.equal(decision.allowed,false);assert.equal(decision.aclAllowed,false);
 // Feature availability must never imply a user is authorized for the business action.
 const small=await manager.setFlag("erp","sandbox","orders-approve-ui",{...first,expectedVersion:1,idempotencyKey:"small",rolloutPercent:20});
 assert.equal(small.version,2);
 const b=(await s.evaluate("erp","sandbox","orders-approve-ui",ctx)).bucket;
 await manager.setFlag("erp","sandbox","orders-approve-ui",{...first,expectedVersion:2,idempotencyKey:"disable",enabled:false});
 assert.equal(await s.isEnabled("erp","sandbox","orders-approve-ui",ctx),false);
 const restored=await manager.rollbackFlag("erp","sandbox","orders-approve-ui",{expectedVersion:3,targetVersion:1,idempotencyKey:"restore",reason:"release_rollback"});
 assert.equal(restored.version,4);assert.equal(restored.sourceVersion,1);
 const result=await s.evaluate("erp","sandbox","orders-approve-ui",ctx);assert.equal(result.bucket,b);assert.equal(result.enabled,true);
 assert.equal((await manager.flagHistory("erp","sandbox","orders-approve-ui")).items.length,4);
 await manager.setSetting("erp","dev","ui.page-size",{type:"integer",value:10,enabled:true,expectedVersion:0,idempotencyKey:"dev"});
 await manager.setSetting("erp","sandbox","ui.page-size",{type:"integer",value:25,enabled:true,expectedVersion:0,idempotencyKey:"sandbox"});
 await manager.setSetting("erp","production","ui.page-size",{type:"integer",value:50,enabled:true,expectedVersion:0,idempotencyKey:"production-representation"});
 assert.equal(await d.valueOrDefault("erp","dev","ui.page-size","integer",1),10);
 assert.equal(await s.valueOrDefault("erp","sandbox","ui.page-size","integer",1),25);
 assert.equal(await pr.valueOrDefault("erp","production","ui.page-size","integer",1),50);
 assert.equal(await w.valueOrDefault("warehouse","sandbox","ui.page-size","integer",1),1);
 assert.equal(await other.valueOrDefault("erp","sandbox","ui.page-size","integer",1),1);
 await denied(()=>d.value("erp","production","ui.page-size"),[403]);
 await denied(()=>manager.setSetting("erp","sandbox","api-key",{type:"string",value:"synthetic-rejected",enabled:true,expectedVersion:0,idempotencyKey:"reject"}),[400]);
 await denied(()=>manager.setSetting("erp","sandbox","ui.page-size",{type:"string",value:"25",enabled:true,expectedVersion:1,idempotencyKey:"type-change"}),[409]);
 await manager.setSetting("erp","sandbox","ui.page-size",{type:"integer",value:25,enabled:false,expectedVersion:1,idempotencyKey:"disabled"});
 assert.equal(await s.valueOrDefault("erp","sandbox","ui.page-size","integer",1),1);
 await manager.rollbackSetting("erp","sandbox","ui.page-size",{expectedVersion:2,targetVersion:1,idempotencyKey:"restore-size",reason:"configuration_error"});
 assert.equal(await s.valueOrDefault("erp","sandbox","ui.page-size","integer",1),25);
 // Live permission revocation overrides any successful feature decision.
 await db.query("DELETE FROM role_permissions WHERE role_id=$1 AND code='configuration.evaluate'",[role]);
 assert.equal(await user.isEnabled("erp","sandbox","orders-approve-ui",{channel:"web",clientVersion:"2.1.0"}),false);
 await db.query("DELETE FROM permissions WHERE application_id=$1 AND code='configuration.manage'",[control.name]);
 await denied(()=>manager.setFlag("erp","sandbox","cannot-write",first),[401,403]);
 // An operator config replacement cannot silently move an already bound product's data.
 await stop(api);api=undefined;
 api=start({...apiEnv,WCP_CONFIG_PRODUCTS:JSON.stringify(scopes.map(v=>v.resource===sandbox.name?{...v,resource:rebound.name}:v))});await ready();
 const replacement=sdk(rebound.name,reboundToken);
 await denied(()=>replacement.value("erp","sandbox","ui.page-size"),[403]);
 await denied(()=>s.value("erp","sandbox","ui.page-size"),[403]);
 assert.equal(await replacement.valueOrDefault("erp","sandbox","ui.page-size","integer",1),1);
 console.log("Actual Imbria native OAuth + Configuration HTTP API/SDK: exact product/env and tenant isolation, separate DBs, cohort/flag constraints, immutable revisions/rollback, typed non-secret settings, live ACL denial/revocation, resource rebinding denial passed.");
}finally{
 await stop(api);await iam?.close();
 for(const name of allocated.reverse())await admin.query("DROP DATABASE "+name);
 await admin.end();rmSync(temp,{recursive:true,force:true});
}
