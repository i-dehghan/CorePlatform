// Actual local Imbria + independently spawned Vault with separate disposable
// PostgreSQL databases, synthetic credentials only. Never uses a real KMS.
import assert from "node:assert/strict";
import {randomUUID,randomBytes,createHash} from "node:crypto";
import {createServer} from "node:net";
import {mkdtempSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {resolve,join} from "node:path";
import {pathToFileURL} from "node:url";
import {spawn} from "node:child_process";
import {once} from "node:events";
import {Pool} from "pg";
import {VaultClient,CorePlatformError} from "../dist/packages/sdk/src/server.js";
if(process.env.WCP_TEST_NATIVE_POSTGRES!=="1")throw Error("Vault acceptance requires disposable native PostgreSQL");
const adminUrl=new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL??"");
if(!["127.0.0.1","localhost","[::1]"].includes(adminUrl.hostname)||adminUrl.pathname!=="/postgres"||adminUrl.username!=="wcp_ci")throw Error("Use isolated loopback wcp_ci/postgres only");
const admin=new Pool({connectionString:adminUrl.href}),allocated=[],children=[];
const temp=mkdtempSync(join(tmpdir(),"wcp-vault-")),root=resolve(process.env.IMBRIA_REPO_DIR??"../IAM"),load=path=>import(pathToFileURL(join(root,"apps/api/dist",path)).href);
const tenant=randomUUID(),foreign=randomUUID(),ports=new Set();
let iam,api,vaultDb;
async function disposableDb(label){
 const name="wcp_vault_"+label+"_"+randomBytes(6).toString("hex")+"_ci";await admin.query("CREATE DATABASE "+name);allocated.push(name);
 const u=new URL(adminUrl);u.pathname="/"+name;return u.href;
}
async function port(){for(;;){const s=createServer();await new Promise(resolve=>s.listen(0,"127.0.0.1",resolve));const p=s.address().port;await new Promise(resolve=>s.close(resolve));if(!ports.has(p)){ports.add(p);return p;}}}
async function stop(c){if(c&&c.exitCode===null&&c.signalCode===null){c.kill("SIGTERM");await once(c,"exit");}}
async function ready(base,child){
 const deadline=Date.now()+25000;while(Date.now()<deadline){
  if(child.exitCode!==null)throw Error("Vault process exited");
  try{const r=await fetch(base+"/health/ready");if(r.ok&&(await r.json()).service==="vault")return;}catch{}
  await new Promise(resolve=>setTimeout(resolve,200));
 }throw Error("Vault readiness timeout");
}
async function machineToken(central,m,permissions){
 const r=await fetch(central+"/oidc/token",{method:"POST",headers:{authorization:"Basic "+Buffer.from(m.clientId+":"+m.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},
 body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+m.resource,scope:permissions.join(" ")}),redirect:"error"});
 assert.equal(r.status,200);return(await r.json()).access_token;
}
async function userToken(central,res,password){
 const cookies=new Map(),callback=central+"/test/callback",verifier=randomBytes(32).toString("base64url"),state=randomUUID();
 const browser=async(path,opts={})=>{
  const headers={...(opts.headers??{})};if(cookies.size)headers.Cookie=[...cookies].map(([k,v])=>k+"="+v).join("; ");
  const r=await fetch(new URL(path,central),{...opts,headers,redirect:"manual",signal:AbortSignal.timeout(10000)});
  for(const c of r.headers.getSetCookie()){const pair=c.split(";")[0],i=pair.indexOf("=");cookies.set(pair.slice(0,i),pair.slice(i+1));}return r;
 };
 let r=await browser("/oidc/auth?"+new URLSearchParams({client_id:res.name,redirect_uri:callback,response_type:"code",scope:"openid profile",state,nonce:randomUUID(),code_challenge:createHash("sha256").update(verifier).digest("base64url"),code_challenge_method:"S256"}));
 for(let i=0;i<12;i++){
  const loc=r.headers.get("location");assert.ok(loc,"Expected OIDC redirect");const u=new URL(loc,central);
  if(u.href.startsWith(callback)){
   assert.equal(u.searchParams.get("state"),state);
   const t=await browser("/oidc/token",{method:"POST",headers:{authorization:"Basic "+Buffer.from(res.name+":"+res.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},
    body:new URLSearchParams({grant_type:"authorization_code",code:u.searchParams.get("code"),code_verifier:verifier,redirect_uri:callback})});
   assert.equal(t.status,200);return(await t.json()).access_token;
  }
  if(u.pathname.startsWith("/interaction/")){
   const d=await browser(u.pathname+"/details");assert.equal(d.status,200);const login=(await d.json()).prompt==="login";
   const n=await browser(u.pathname+(login?"/password":"/consent"),{method:"POST",headers:{origin:central,"content-type":"application/json"},body:JSON.stringify(login?{identifier:"vault-fixture",password}:{accept:true})});
   assert.equal(n.status,201);r=await browser((await n.json()).redirect);
  }else r=await browser(u.href);
 }throw Error("OIDC redirect limit");
}
const denied=async(fn,status)=>assert.rejects(fn,e=>e instanceof CorePlatformError&&(Array.isArray(status)?status.includes(e.status):e.status===status));
const material=()=>randomBytes(32).toString("base64url"),different=v=>(v[0]==="A"?"B":"A")+v.slice(1);
try{
 const identityUrl=await disposableDb("identity"),vaultUrl=await disposableDb("encrypted");
 const centralPort=await port(),vaultPort=await port(),central="http://127.0.0.1:"+centralPort,origin="http://127.0.0.1:"+vaultPort;
 for(const name of ["DATABASE_URL","IMBRIA_REDIS_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","KAVENEGAR_API_KEY","SMTP_PASSWORD","IMBRIA_INSTANCE_ID","IMBRIA_SANDBOX_TLS","IMBRIA_SMS_DISPATCH_URL","IMBRIA_SMS_DISPATCH_TOKEN","IMBRIA_SMS_DISPATCH_TEST","WCP_VAULT_LOCAL_KEYS","WCP_VAULT_ACTIVE_KEY","WCP_VAULT_SCOPES","WCP_VAULT_ALLOW_PGLITE"])delete process.env[name];
 Object.assign(process.env,{PUBLIC_ORIGIN:central,DATABASE_URL:identityUrl,IAM_TEST_DB:"memory",IAM_SECRETS_FILE:join(temp,"secrets.json"),NODE_ENV:"test",OTP_MODE:"sandbox",EMAIL_MODE:"sandbox",CAPTCHA_MODE:"disabled",IMBRIA_DATA_PLANE:"shared"});
 const {provisionSecrets}=await load("platform/config.js");provisionSecrets();
 const {createApp}=await load("main.js"),{Database}=await load("platform/db.js"),{createClientSecret}=await load("protocol/client-policy.js"),{hashPassword}=await load("identity/service.js");
 iam=await createApp();await iam.listen(centralPort,"127.0.0.1");const db=iam.get(Database);
 for(const [id,slug] of [[tenant,"vault-fixture-tenant"],[foreign,"vault-fixture-foreign"]])await db.query("INSERT INTO organizations(id,slug,name) VALUES($1,$2,$2)",[id,slug]);
 const all=["vault.metadata","vault.read","vault.write","vault.rotate"];
 async function resource(name,org){
  const rs=createClientSecret(name);
  await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext) VALUES($1,$2,$1,$3,'[]','confidential',$4)",[name,org,JSON.stringify([central+"/test/callback"]),rs.ciphertext]);
  for(const p of all)await db.query("INSERT INTO permissions(application_id,code) VALUES($1,$2)",[name,p]);return{name,org,secret:rs.secret};
 }
 async function machine(name,target,permissions){
  const ms=createClientSecret(name);await db.query("INSERT INTO applications(id,organization_id,name,redirect_uris,logout_uris,auth_type,client_secret_ciphertext,machine_target_id,machine_scopes) VALUES($1,$2,$1,'[]','[]','machine',$3,$4,$5)",[name,target.org,ms.ciphertext,target.name,JSON.stringify(permissions)]);
  return{clientId:name,resource:target.name,secret:ms.secret,org:target.org};
 }
 const sandbox=await resource("fixture-vault-erp-sandbox",tenant),dev=await resource("fixture-vault-erp-dev",tenant),alien=await resource("fixture-vault-foreign",foreign);
 const writer=await machine("fixture-vault-writer",sandbox,["vault.write"]),reader=await machine("fixture-vault-reader",sandbox,["vault.read"]),rotator=await machine("fixture-vault-rotator",sandbox,["vault.rotate"]);
 const development=await machine("fixture-vault-development",dev,all),outsider=await machine("fixture-vault-outsider",alien,all);
 const subject=randomUUID(),role=randomUUID(),password=randomBytes(24).toString("base64url");
 await db.query("INSERT INTO identities(id,email,username,name,password_hash) VALUES($1,'vault-fixture@example.invalid','vault-fixture','Fixture',$2)",[subject,await hashPassword(password)]);
 await db.query("INSERT INTO memberships(organization_id,identity_id) VALUES($1,$2)",[tenant,subject]);
 await db.query("INSERT INTO roles(id,application_id,name) VALUES($1,$2,'vault-operator')",[role,sandbox.name]);
 for(const p of all)await db.query("INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",[role,sandbox.name,p]);
 await db.query("INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",[subject,role]);
 const tokens=await Promise.all([machineToken(central,writer,["vault.write"]),machineToken(central,reader,["vault.read"]),machineToken(central,rotator,["vault.rotate"]),machineToken(central,development,all),machineToken(central,outsider,all),userToken(central,sandbox,password)]);
 const sdk=(res,token)=>new VaultClient({baseUrl:origin+"/",resource:res,token:async()=>token,allowLoopbackHttp:true});
 const w=sdk(writer.resource,tokens[0]),r=sdk(reader.resource,tokens[1]),rot=sdk(rotator.resource,tokens[2]),d=sdk(development.resource,tokens[3]),other=sdk(outsider.resource,tokens[4]),operator=sdk(sandbox.name,tokens[5]);
 const scopes=[{organizationId:tenant,product:"erp",environment:"sandbox",resource:sandbox.name},{organizationId:tenant,product:"erp",environment:"dev",resource:dev.name},{organizationId:foreign,product:"erp",environment:"sandbox",resource:alien.name}];
 const key1=material(),key2=material();
 const baseEnv={...process.env,DATABASE_URL:vaultUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify(Object.fromEntries([sandbox,dev,alien].map(x=>[x.name,x.org]))),PORT:String(vaultPort),HOST:"127.0.0.1",WCP_VAULT_SCOPES:JSON.stringify(scopes)};
 async function launch(active,keys){
  api=spawn(process.execPath,["dist/scripts/start.js","vault"],{env:{...baseEnv,WCP_VAULT_ACTIVE_KEY:active,WCP_VAULT_LOCAL_KEYS:JSON.stringify(keys)},stdio:["ignore","ignore","inherit"]});children.push(api);await ready(origin,api);
 }
 await launch("local-v1",{"local-v1":key1});vaultDb=new Pool({connectionString:vaultUrl});
 const item="fixture.credential",v1=material(),v2=material(),v3=material(),foreignValue=material(),requests=new Map();
 const body=(expectedVersion,label,valueBase64)=>{if(!requests.has(label))requests.set(label,randomUUID());return{expectedVersion,idempotencyKey:requests.get(label),valueBase64};};
 const first=await w.write("erp","sandbox",item,body(0,"initial",v1));assert.equal(first.version,1);assert.equal(first.keyId,"local-v1");
 assert.deepEqual(await w.write("erp","sandbox",item,body(0,"initial",v1)),first);
 await denied(()=>w.write("erp","sandbox",item,body(0,"initial",v2)),409);
 const race=await Promise.allSettled([w.write("erp","sandbox",item,body(1,"race-a",v2)),w.write("erp","sandbox",item,body(1,"race-b",v3))]);
 assert.deepEqual(race.map(x=>x.status).sort(),["fulfilled","rejected"]);const latest=race[0].status==="fulfilled"?v2:v3;
 assert.ok((await r.read("erp","sandbox",item)).valueBase64===latest);
 await denied(()=>w.read("erp","sandbox",item),403);await denied(()=>r.write("erp","sandbox",item,body(2,"deny",v1)),403);
 await denied(()=>operator.read("erp","sandbox",item),403);await denied(()=>operator.write("erp","sandbox",item,body(2,"deny",v1)),403);await denied(()=>operator.rewrap("erp","sandbox",item,1,"local-v1"),403);
 await denied(()=>d.read("erp","sandbox",item),403);await denied(()=>other.read("erp","sandbox",item),404);
 await other.write("erp","sandbox",item,body(0,"initial",foreignValue));
 assert.ok((await other.read("erp","sandbox",item)).valueBase64===foreignValue);assert.ok((await r.read("erp","sandbox",item)).valueBase64===latest);
 const metadata=await operator.versions("erp","sandbox",item);assert.equal(metadata.items.length,2);
 for(const raw of [v1,v2,v3,foreignValue,key1,key2])assert.ok(!JSON.stringify(metadata).includes(raw));
 const [before]=(await vaultDb.query("SELECT ciphertext FROM vault_versions WHERE organization_id=$1 AND version=2",[tenant])).rows;
 await stop(api);await launch("local-v2",{"local-v1":key1,"local-v2":key2});
 const rotation=await Promise.allSettled([rot.rewrap("erp","sandbox",item,1,"local-v1"),rot.rewrap("erp","sandbox",item,1,"local-v1")]);assert.deepEqual(rotation.map(x=>x.status).sort(),["fulfilled","rejected"]);
 await rot.rewrap("erp","sandbox",item,2,"local-v1");await other.rewrap("erp","sandbox",item,1,"local-v1");
 const [rewrapped]=(await vaultDb.query("SELECT ciphertext,key_id FROM vault_versions WHERE organization_id=$1 AND version=2",[tenant])).rows;
 assert.equal(rewrapped.ciphertext,before.ciphertext);assert.equal(rewrapped.key_id,"local-v2");
 await vaultDb.query("UPDATE vault_versions SET ciphertext=$1 WHERE organization_id=$2 AND version=2",[different(before.ciphertext),tenant]);
 await denied(()=>r.read("erp","sandbox",item),503);await denied(()=>rot.rewrap("erp","sandbox",item,2,"local-v2"),503);
 await vaultDb.query("UPDATE vault_versions SET ciphertext=$1 WHERE organization_id=$2 AND version=2",[before.ciphertext,tenant]);
 await stop(api);await launch("local-v2",{"local-v2":key2});
 assert.ok((await r.read("erp","sandbox",item)).valueBase64===latest);assert.equal((await w.write("erp","sandbox",item,body(0,"initial",v1))).keyId,"local-v2");
 assert.ok((await other.read("erp","sandbox",item)).valueBase64===foreignValue);
 const third=await w.write("erp","sandbox",item,body(2,"third",v1));assert.equal(third.version,3);assert.equal(third.keyId,"local-v2");
 const persisted=(await vaultDb.query("SELECT version,key_id,ciphertext,nonce,tag,wrapped_ciphertext,wrapped_nonce,wrapped_tag FROM vault_versions")).rows;
 assert.ok(persisted.every(x=>x.key_id==="local-v2"));
 for(const raw of [v1,v2,v3,foreignValue,key1,key2])assert.ok(!JSON.stringify(persisted).includes(raw));
 await stop(api);await launch("local-v2",{"local-v2":material()});await denied(()=>r.read("erp","sandbox",item),503);
 assert.equal((await operator.versions("erp","sandbox",item)).items.length,3);
 await stop(api);await launch("local-v2",{"local-v2":key2});assert.ok((await r.read("erp","sandbox",item)).valueBase64===v1);
 const beforeRevoke=(await vaultDb.query("SELECT count(*)::text AS n FROM vault_audit WHERE organization_id=$1 AND action='read'",[tenant])).rows[0].n;
 await db.query("UPDATE applications SET machine_scopes='[]' WHERE id=$1",[reader.clientId]);await denied(()=>r.read("erp","sandbox",item),[401,403]);
 assert.equal((await vaultDb.query("SELECT count(*)::text AS n FROM vault_audit WHERE organization_id=$1 AND action='read'",[tenant])).rows[0].n,beforeRevoke);
 const audit=(await vaultDb.query("SELECT action,previous_key_id,key_id FROM vault_audit WHERE organization_id=$1",[tenant])).rows;
 assert.equal(audit.filter(x=>x.action==="write").length,3);assert.equal(audit.filter(x=>x.action==="rewrap").length,2);
 console.log("Vault acceptance: actual independent API across key-ring restarts, two native PostgreSQL DBs, real Imbria user/machine permissions, exact tenant/product isolation, ciphertext privacy, concurrency/CAS, tamper/wrong-key refusal, wrap-only rotation and live revocation passed.");
}finally{
 for(const c of children.reverse())await stop(c);await iam?.close();await vaultDb?.end();for(const name of allocated.reverse())await admin.query("DROP DATABASE IF EXISTS "+name);await admin.end();rmSync(temp,{recursive:true,force:true});
}
