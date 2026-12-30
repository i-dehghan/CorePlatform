// Actual local Imbria + Configuration + Event Bus processes on independent
// disposable PostgreSQL databases; no production, provider or external traffic.
import assert from "node:assert/strict";
import { randomUUID,randomBytes } from "node:crypto";
import { createServer } from "node:net";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve,join } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Pool } from "pg";
import { VaultClient } from "../dist/packages/sdk/src/server.js";
const productPilot=process.env.WCP_PRODUCT_PILOT==="1";
import { CorePlatformClient,CorePlatformError,ConfigurationClient } from "../dist/packages/sdk/src/index.js";
if(process.env.WCP_TEST_NATIVE_POSTGRES!=="1")throw Error("Configuration bridge acceptance requires disposable native PostgreSQL");
const adminUrl=new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL??"");
if(!["127.0.0.1","localhost","[::1]"].includes(adminUrl.hostname)||adminUrl.pathname!=="/postgres"||adminUrl.username!=="wcp_ci")
 throw Error("Use isolated loopback wcp_ci/postgres only");
const admin=new Pool({connectionString:adminUrl.href}),allocated=[],children=[];
const temp=mkdtempSync(join(tmpdir(),"wcp-config-change-"));
const root=resolve(process.env.IMBRIA_REPO_DIR??"../IAM"),load=path=>import(pathToFileURL(join(root,"apps/api/dist",path)).href);
const tenant=randomUUID(),foreign=randomUUID();
let iam,worker,configurationDb;
async function disposableDb(label){
 const name="wcp_config_event_"+label+"_"+randomBytes(6).toString("hex")+"_ci";
 await admin.query("CREATE DATABASE "+name);allocated.push(name);
 const u=new URL(adminUrl);u.pathname="/"+name;return u.href;
}
async function port(){
 const s=createServer();await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));const p=s.address().port;
 await new Promise(resolve=>s.close(resolve));return p;
}
async function stop(c){if(c&&c.exitCode===null&&c.signalCode===null){c.kill("SIGTERM");await once(c,"exit");}}
function start(script,args,env){
 const child=spawn(process.execPath,[script,...args],{env,stdio:["ignore","ignore","inherit"]});children.push(child);return child;
}
async function wait(check,label,ms=25000){
 const deadline=Date.now()+ms;while(Date.now()<deadline){
  if(await check())return;
  await new Promise(resolve=>setTimeout(resolve,200));
 }
 throw Error("Timed out: "+label);
}
async function ready(base,service,child){
 await wait(async()=>{
  if(child.exitCode!==null)throw Error(service+" exited");
  try{const r=await fetch(base+"/health/ready");return r.ok&&(await r.json()).service===service;}catch{return false;}
 },"service readiness");
}
const token=(central,m,permissions)=>fetch(central+"/oidc/token",{method:"POST",
 headers:{authorization:"Basic "+Buffer.from(m.clientId+":"+m.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},
 body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+m.resource,scope:permissions.join(" ")}),redirect:"error"});
async function client(central,base,m,permissions){
 const r=await token(central,m,permissions);assert.equal(r.status,200);
 const bearer=(await r.json()).access_token;
 return new CorePlatformClient({baseUrl:base+"/",resource:m.resource,token:async()=>bearer,allowLoopbackHttp:true});
}
try{
 const identityUrl=await disposableDb("identity"),configUrl=await disposableDb("values"),eventUrl=await disposableDb("event");
 const centralPort=await port(),configurationPort=await port(),eventPort=await port();
 const central="http://127.0.0.1:"+centralPort,configuration="http://127.0.0.1:"+configurationPort,eventBus="http://127.0.0.1:"+eventPort;
 for(const name of ["DATABASE_URL","IMBRIA_REDIS_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","KAVENEGAR_API_KEY","SMTP_PASSWORD","IMBRIA_INSTANCE_ID","IMBRIA_SANDBOX_TLS","IMBRIA_SMS_DISPATCH_URL","IMBRIA_SMS_DISPATCH_TOKEN","IMBRIA_SMS_DISPATCH_TEST","WCP_CONFIG_EVENT_ROUTES","WCP_CONFIG_EVENT_SECRETS","WCP_EVENT_ENDPOINTS","WCP_EVENT_SIGNING_KEYS"])delete process.env[name];
 Object.assign(process.env,{PUBLIC_ORIGIN:central,DATABASE_URL:identityUrl,IAM_TEST_DB:"memory",IAM_SECRETS_FILE:join(temp,"secrets.json"),NODE_ENV:"test",OTP_MODE:"sandbox",EMAIL_MODE:"sandbox",CAPTCHA_MODE:"disabled",IMBRIA_DATA_PLANE:"shared"});
 const {provisionSecrets}=await load("platform/config.js");provisionSecrets();
 const {createApp}=await load("main.js"),{Database}=await load("platform/db.js"),{createClientSecret}=await load("protocol/client-policy.js");
 iam=await createApp();await iam.listen(centralPort,"127.0.0.1");const db=iam.get(Database);
 for(const [id,slug] of [[tenant,"change-event-tenant"],[foreign,"change-event-foreign"]])await db.query("INSERT INTO organizations(id,slug,name) VALUES($1,$2,$2)",[id,slug]);
 async function resource(name,org,permissions){
  const rs=createClientSecret(name);
  await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,$3,'[]','confidential',$4)",[name,org,JSON.stringify([central+"/test/callback"]),rs.ciphertext]);
  for(const p of permissions)await db.query("INSERT INTO permissions(application_id,code) VALUES($1,$2)",[name,p]);
  return{name,org};
 }
 async function machine(name,target,permissions){
  const ms=createClientSecret(name);
  await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",[name,target.org,ms.ciphertext,target.name,JSON.stringify(permissions)]);
  return{clientId:name,resource:target.name,secret:ms.secret,org:target.org};
 }
 const managerPermissions=["configuration.read","configuration.manage","configuration.rollback"],productPermissions=["configuration.evaluate","configuration.consume"],operatorPermissions=["events.read","events.manage","events.consume"];
 const control=await resource("change-config-control",tenant,managerPermissions),foreignControl=await resource("change-foreign-control",foreign,managerPermissions);
 const sandbox=await resource("change-config-erp-sandbox",tenant,productPermissions),dev=await resource("change-config-erp-dev",tenant,productPermissions),alien=await resource("change-config-foreign",foreign,productPermissions);
 const target=await resource("change-events-erp-sandbox",tenant,["events.publish"]),operations=await resource("change-events-ops",tenant,operatorPermissions),foreignEvents=await resource("change-events-foreign",foreign,operatorPermissions);
 const manager=await machine("change-config-manager",control,managerPermissions),foreignManager=await machine("change-foreign-manager",foreignControl,managerPermissions),product=await machine("change-config-product",sandbox,productPermissions);
 const publisher=await machine("change-event-publisher",target,["events.publish"]),consumer=await machine("change-event-consumer",operations,operatorPermissions),foreignConsumer=await machine("change-event-foreign-reader",foreignEvents,operatorPermissions);
 const scopes=[
  {organizationId:tenant,product:"erp",environment:"sandbox",resource:sandbox.name},
  {organizationId:tenant,product:"erp",environment:"dev",resource:dev.name},
  {organizationId:foreign,product:"erp",environment:"sandbox",resource:alien.name},
 ];
 const route={organizationId:tenant,product:"erp",environment:"sandbox",sourceResource:sandbox.name,eventResource:target.name,clientId:publisher.clientId,endpoint:eventBus+"/"};
 const configEnv={...process.env,DATABASE_URL:configUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify(Object.fromEntries([control,foreignControl,sandbox,dev,alien].map(r=>[r.name,r.org]))),
  PORT:String(configurationPort),HOST:"127.0.0.1",WCP_CONFIG_PRODUCTS:JSON.stringify(scopes),WCP_CONFIG_EVENT_ROUTES:JSON.stringify([route])};
 const eventEnv={...process.env,DATABASE_URL:eventUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify(Object.fromEntries([target,operations,foreignEvents].map(r=>[r.name,r.org]))),PORT:String(eventPort),HOST:"127.0.0.1"};
 const configProcess=start("dist/scripts/start.js",["configuration"],configEnv),eventProcess=start("dist/scripts/start.js",["events"],eventEnv);
 await Promise.all([ready(configuration,"configuration",configProcess),ready(eventBus,"events",eventProcess)]);
 configurationDb=new Pool({connectionString:configUrl});
 const managerSdk=new ConfigurationClient(await client(central,configuration,manager,managerPermissions));
 const foreignSdk=new ConfigurationClient(await client(central,configuration,foreignManager,managerPermissions));
 const consumingSdk=new ConfigurationClient(await client(central,configuration,product,productPermissions));
 const bus=await client(central,eventBus,consumer,operatorPermissions),otherBus=await client(central,eventBus,foreignConsumer,operatorPermissions);
 const sub=await bus.json("POST","/api/v1/events/subscriptions",{name:"Synthetic product refresh",eventType:"configuration.revision.changed",mode:"pull"});
 const setting=(v,key,value)=>({expectedVersion:v,idempotencyKey:key,type:"string",enabled:true,value});
 const flag={expectedVersion:0,idempotencyKey:"flag",enabled:true,rolloutPercent:100,allowlist:["fixture-subject"],denylist:[]};
 await managerSdk.setFlag("erp","sandbox","sample-feature",flag);
 await managerSdk.setSetting("erp","sandbox","sample-caption",setting(0,"initial","nonsecret-local-value"));
 await managerSdk.setSetting("erp","sandbox","sample-caption",setting(1,"change","nonsecret-updated-value"));
 const restored=await managerSdk.rollbackSetting("erp","sandbox","sample-caption",{expectedVersion:2,targetVersion:1,idempotencyKey:"restore",reason:"operator_reviewed"});
 assert.equal(restored.version,3);
 assert.deepEqual(await managerSdk.rollbackSetting("erp","sandbox","sample-caption",{expectedVersion:2,targetVersion:1,idempotencyKey:"restore",reason:"operator_reviewed"}),restored);
 await managerSdk.setFlag("erp","dev","sample-feature",flag);
 await foreignSdk.setFlag("erp","sandbox","sample-feature",flag);
 assert.deepEqual((await managerSdk.changeStatus("erp","sandbox")).counts,{pending:4,leased:0,dead:0,delivered:0});
 assert.equal((await managerSdk.changeStatus("erp","dev")).enabled,false);
 assert.equal((await foreignSdk.changeStatus("erp","sandbox")).counts.pending,0);
 await assert.rejects(()=>consumingSdk.changeStatus("erp","sandbox"),e=>e instanceof CorePlatformError&&e.status===403);
 assert.equal((await consumingSdk.value("erp","sandbox","sample-caption")).value,"nonsecret-local-value");
 assert.equal(await consumingSdk.isEnabled("erp","sandbox","sample-feature",{subjectRef:"fixture-subject"}),true);

 // Independent optional synthetic product pilot: no production service or provider involved.
 let vaultSdk,foreignVault,secretBytes,vaultProcess,vaultOpts,vaultBase;
 if(productPilot){
  const vaultUrl=await disposableDb("vault"),vaultPort=await port();
  vaultBase="http://127.0.0.1:"+vaultPort;
  const vaultPermissions=["vault.write","vault.read","vault.metadata"];
  const ownedVault=await resource("pilot-vault-erp",tenant,vaultPermissions),alienVault=await resource("pilot-vault-foreign",foreign,vaultPermissions);
  const ownMachine=await machine("pilot-vault-machine",ownedVault,vaultPermissions),foreignMachine=await machine("pilot-vault-alien",alienVault,vaultPermissions);
  const scopes=[{organizationId:tenant,product:"erp",environment:"sandbox",resource:ownedVault.name},{organizationId:foreign,product:"erp",environment:"sandbox",resource:alienVault.name}];
  vaultOpts={...process.env,DATABASE_URL:vaultUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify({[ownedVault.name]:tenant,[alienVault.name]:foreign}),PORT:String(vaultPort),HOST:"127.0.0.1",WCP_VAULT_SCOPES:JSON.stringify(scopes),WCP_VAULT_ACTIVE_KEY:"fixture-key",WCP_VAULT_LOCAL_KEYS:JSON.stringify({"fixture-key":randomBytes(32).toString("base64url")})};
  vaultProcess=start("dist/scripts/start.js",["vault"],vaultOpts);await ready(vaultBase,"vault",vaultProcess);
  async function vaultClient(m){const r=await token(central,m,vaultPermissions);assert.equal(r.status,200);const bearer=(await r.json()).access_token;return new VaultClient({baseUrl:vaultBase+"/",resource:m.resource,token:async()=>bearer,allowLoopbackHttp:true});}
  vaultSdk=await vaultClient(ownMachine);foreignVault=await vaultClient(foreignMachine);
  secretBytes=randomBytes(32).toString("base64url");
  const metadata=await vaultSdk.write("erp","sandbox","fixture.credential",{expectedVersion:0,idempotencyKey:randomUUID(),valueBase64:secretBytes});
  assert.equal(metadata.version,1);assert.ok(!JSON.stringify(metadata).includes(secretBytes));
  assert.equal((await vaultSdk.read("erp","sandbox","fixture.credential")).valueBase64,secretBytes);
  assert.deepEqual((await foreignVault.list("erp","sandbox")).items,[]);
  await assert.rejects(()=>foreignVault.read("erp","sandbox","fixture.credential"),e=>e instanceof CorePlatformError&&e.status===404);
  await assert.rejects(()=>vaultSdk.read("erp","dev","fixture.credential"),e=>e instanceof CorePlatformError&&e.status===403);
  const wrongAudience=await client(central,vaultBase,product,productPermissions);
  await assert.rejects(()=>wrongAudience.json("GET","/api/v1/vault/products/erp/environments/sandbox/secrets/fixture.credential/value"),e=>e instanceof CorePlatformError&&[401,403].includes(e.status));
 }
 const workerEnv={...configEnv,WCP_CONFIG_EVENT_SECRETS:JSON.stringify({[publisher.clientId]:publisher.secret})};
 worker=start("dist/scripts/configuration-event-worker.js",[],workerEnv);
 await wait(async()=>{assert.equal(worker.exitCode,null);return (await managerSdk.changeStatus("erp","sandbox")).counts.delivered===4;},"four durable change deliveries");
 const inboxPath="/api/v1/events/subscriptions/"+sub.id+"/inbox";
 const inbox=await bus.json("GET",inboxPath);assert.equal(inbox.items.length,4);
 assert.equal(new Set(inbox.items.map(x=>x.eventId)).size,4);
 for(const item of inbox.items){
  assert.deepEqual(Object.keys(item.event.data).sort(),["action","environment","kind","product","version"]);
  assert.equal(item.event.source,target.name);assert.equal(item.event.data.product,"erp");
  assert.equal(item.event.data.environment,"sandbox");
  // Refresh from the product's own exact-audience Configuration API. The
  // metadata hint alone does not grant authorization or supply values.
  assert.equal((await consumingSdk.value("erp","sandbox","sample-caption")).value,"nonsecret-local-value");
  if(productPilot){assert.ok(!JSON.stringify(item).includes(secretBytes));assert.equal((await vaultSdk.read("erp","sandbox","fixture.credential")).valueBase64,secretBytes);}
  await bus.json("POST",inboxPath+"/"+item.id+"/ack",{});
 }
 assert.equal((await bus.json("GET",inboxPath)).items.length,0);
 const metadata=JSON.stringify(inbox);
 for(const privateInput of ["sample-caption","sample-feature","fixture-subject","nonsecret-updated-value","nonsecret-local-value","operator_reviewed",manager.clientId])
  assert.ok(!metadata.includes(privateInput));
 await assert.rejects(()=>otherBus.json("GET",inboxPath),e=>e instanceof CorePlatformError&&e.status===404);
 // Live IdP scope revocation prevents publication. Restore the same client
 // permission, release deferred retry, and restart worker on a persisted lease.
 await stop(worker);
 await db.query("UPDATE applications SET machine_scopes='[]' WHERE id=$1",[publisher.clientId]);
 await managerSdk.setSetting("erp","sandbox","sample-caption",setting(3,"revoked","nonsecret-restored-value"));
 worker=start("dist/scripts/configuration-event-worker.js",[],workerEnv);
 await wait(async()=>{const r=await configurationDb.query("SELECT attempts,state FROM configuration_change_outbox WHERE state<>'delivered'");return r.rows.length===1&&r.rows[0].attempts>0&&r.rows[0].state!=="leased";},"revoked OAuth rejected");
 await stop(worker);assert.equal((await bus.json("GET",inboxPath)).items.length,0);
 await db.query("UPDATE applications SET machine_scopes=$2 WHERE id=$1",[publisher.clientId,JSON.stringify(["events.publish"])]);
 // Recreate a crash after a lease claim, without touching any pre-existing data.
 await configurationDb.query("UPDATE configuration_change_outbox SET state='leased',lease_id=$1,lease_until=now()-interval '1 second',available_at=now() WHERE state='pending'",[randomUUID()]);
 worker=start("dist/scripts/configuration-event-worker.js",[],workerEnv);
 await wait(async()=>(await managerSdk.changeStatus("erp","sandbox")).counts.delivered===5,"expired lease recovery");
 const recovered=await bus.json("GET",inboxPath);assert.equal(recovered.items.length,1);
 assert.equal(recovered.items[0].event.data.version,4);
 assert.equal((await consumingSdk.value("erp","sandbox","sample-caption")).value,"nonsecret-restored-value");
 await bus.json("POST",inboxPath+"/"+recovered.items[0].id+"/ack",{});
 assert.equal((await bus.json("GET","/api/v1/events/records")).items.length,5);
 if(productPilot){
  await stop(vaultProcess);vaultProcess=start("dist/scripts/start.js",["vault"],vaultOpts);await ready(vaultBase,"vault",vaultProcess);
  assert.equal((await vaultSdk.read("erp","sandbox","fixture.credential")).valueBase64,secretBytes);
  assert.equal((await consumingSdk.value("erp","sandbox","sample-caption")).value,"nonsecret-restored-value");
  assert.ok(!JSON.stringify(recovered).includes(secretBytes));
  await assert.rejects(()=>foreignVault.read("erp","sandbox","fixture.credential"),e=>e instanceof CorePlatformError&&e.status===404);
  console.log("Synthetic product pilot: four independent native DBs, Configuration, Event Bus and Vault processes, exact machine OAuth, configuration refresh after metadata events, restart-persisted Vault value and foreign tenant denial passed.");
 }
 console.log("Configuration change bridge: actual independent API/worker, three native PostgreSQL DBs, real Imbria machine scopes, exact product SDK refresh, five metadata-only events, live revocation, expired lease recovery and tenant isolation passed.");
}finally{
 for(const c of children.reverse())await stop(c);
 await iam?.close();await configurationDb?.end();
 for(const name of allocated.reverse())await admin.query("DROP DATABASE IF EXISTS "+name);
 await admin.end();rmSync(temp,{recursive:true,force:true});
}
