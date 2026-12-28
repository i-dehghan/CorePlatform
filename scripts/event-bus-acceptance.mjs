// Exact local Imbria integration, separate native PostgreSQL databases, actual
// Event API and worker processes, and synthetic loopback receiver only.
import assert from "node:assert/strict";
import { randomUUID,randomBytes,createHash } from "node:crypto";
import { mkdtempSync,rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { resolve,join } from "node:path";
import { pathToFileURL } from "node:url";
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { Pool } from "pg";
import { verifySignature } from "../dist/services/events/src/domain/events.js";
if(process.env.WCP_TEST_NATIVE_POSTGRES!=="1")throw Error("Event bus acceptance requires isolated native PostgreSQL");
const adminUrl=new URL(process.env.WCP_TEST_POSTGRES_ADMIN_URL??"");
if(!["127.0.0.1","localhost","[::1]"].includes(adminUrl.hostname)||adminUrl.pathname!=="/postgres"||adminUrl.username!=="wcp_ci")
 throw Error("Use isolated loopback wcp_ci/postgres only");
const admin=new Pool({connectionString:adminUrl.href}),allocated=[];
const temp=mkdtempSync(join(tmpdir(),"wcp-event-bus-")),central="http://127.0.0.1:18096",eventOrigin="http://127.0.0.1:18098";
const root=resolve(process.env.IMBRIA_REPO_DIR??"../IAM"),load=path=>import(pathToFileURL(join(root,"apps/api/dist",path)).href);
const seller=randomUUID(),foreignOrg=randomUUID(),oldKey=randomBytes(32).toString("hex"),newKey=randomBytes(32).toString("hex");
const received=new Map(),calls=[];
let iam,api,worker,receiver,failMode="retry",firstFailure=true,loseAck=true;
async function disposableDb(label){
 const name="wcp_eventbus_"+label+"_"+randomBytes(8).toString("hex")+"_ci";
 await admin.query("CREATE DATABASE "+name);allocated.push(name);
 const u=new URL(adminUrl);u.pathname="/"+name;return u.href;
}
async function stop(child){
 if(child&&child.exitCode===null&&child.signalCode===null){child.kill("SIGTERM");await once(child,"exit");}
}
async function awaitReady(){
 for(let i=0;i<100;i++){
  if(api.exitCode!==null)throw Error("Event API exited");
  try{const r=await fetch(eventOrigin+"/health/ready");if(r.ok){assert.equal((await r.json()).service,"events");return;}}catch{}
  await new Promise(r=>setTimeout(r,200));
 }
 throw Error("Event API readiness timeout");
}
async function machineToken(m,scope){
 const r=await fetch(central+"/oidc/token",{method:"POST",headers:{authorization:"Basic "+Buffer.from(m.clientId+":"+m.secret).toString("base64"),"content-type":"application/x-www-form-urlencoded"},body:new URLSearchParams({grant_type:"client_credentials",resource:"urn:imbria:api:"+m.resource,scope}),redirect:"error"});
 assert.equal(r.status,200,await r.clone().text());return (await r.json()).access_token;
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
    authorization:"Basic "+Buffer.from(resource+":"+secret).toString("base64"),
    "content-type":"application/x-www-form-urlencoded",
   },body:new URLSearchParams({grant_type:"authorization_code",code:u.searchParams.get("code"),code_verifier:verifier,redirect_uri:callback})});
   assert.equal(t.status,200,await t.clone().text());return(await t.json()).access_token;
  }
  if(u.pathname.startsWith("/interaction/")){
   const d=await browser(u.pathname+"/details");assert.equal(d.status,200);
   const login=(await d.json()).prompt==="login";
   const n=await browser(u.pathname+(login?"/password":"/consent"),{method:"POST",headers:{origin:central,"content-type":"application/json"},body:JSON.stringify(login?{identifier:"events-fixture",password}:{accept:true})});
   assert.equal(n.status,201,await n.clone().text());r=await browser((await n.json()).redirect);
  }else r=await browser(u.href);
 }
 throw Error("OIDC redirect limit");
}
const call=async(token,resource,method,path,body)=>{
 const r=await fetch(eventOrigin+"/api/v1/events"+path,{method,headers:{authorization:"Bearer "+token,"x-imbria-resource":resource,...(body===undefined?{}:{"content-type":"application/json"})},body:body===undefined?undefined:JSON.stringify(body),redirect:"error",signal:AbortSignal.timeout(10000)});
 return{status:r.status,data:await r.json()};
};
const ok=(r,status=201)=>{assert.equal(r.status,status,JSON.stringify(r.data));return r.data;};
try{
 const identityUrl=await disposableDb("identity"),eventsUrl=await disposableDb("events");
 for(const name of ["DATABASE_URL","IMBRIA_REDIS_URL","GOOGLE_CLIENT_ID","GOOGLE_CLIENT_SECRET","KAVENEGAR_API_KEY","SMTP_PASSWORD","IMBRIA_INSTANCE_ID","IMBRIA_SANDBOX_TLS","IMBRIA_SMS_DISPATCH_URL","IMBRIA_SMS_DISPATCH_TOKEN","IMBRIA_SMS_DISPATCH_TEST"])delete process.env[name];
 Object.assign(process.env,{PUBLIC_ORIGIN:central,DATABASE_URL:identityUrl,IAM_TEST_DB:"memory",IAM_SECRETS_FILE:join(temp,"secrets.json"),NODE_ENV:"test",OTP_MODE:"sandbox",EMAIL_MODE:"sandbox",CAPTCHA_MODE:"disabled",IMBRIA_DATA_PLANE:"shared"});
 const {provisionSecrets}=await load("platform/config.js");provisionSecrets();
 const {createApp}=await load("main.js"),{Database}=await load("platform/db.js"),{createClientSecret}=await load("protocol/client-policy.js"),{hashPassword}=await load("identity/service.js");
 iam=await createApp();await iam.listen(18096,"127.0.0.1");const db=iam.get(Database);
 for(const [id,slug] of [[seller,"event-seller"],[foreignOrg,"event-foreign"]])await db.query("INSERT INTO organizations(id,slug,name) VALUES($1,$2,$2)",[id,slug]);
 const scopes=["events.read","events.publish","events.manage","events.consume","events.replay"];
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
 const eventRes=await resource("events-resource",seller,scopes),foreignRes=await resource("foreign-resource",foreignOrg,scopes),wrongRes=await resource("wrong-resource",seller,["events.read"]);
 const producer=await machine("event-producer",eventRes,["events.publish","events.read"]),operator=await machine("event-operator",eventRes,["events.manage","events.consume","events.read","events.replay"]),foreign=await machine("event-foreign-machine",foreignRes,scopes),wrong=await machine("event-wrong-machine",wrongRes,["events.read"]);
 const uid=randomUUID(),role=randomUUID(),password=randomBytes(24).toString("base64url");
 await db.query("INSERT INTO identities(id,email,username,name,password_hash) VALUES($1,'events-fixture@example.invalid','events-fixture','Fixture',$2)",[uid,await hashPassword(password)]);
 await db.query("INSERT INTO memberships(organization_id,identity_id) VALUES($1,$2)",[seller,uid]);
 await db.query("INSERT INTO roles(id,application_id,name) VALUES($1,$2,'event-reader')",[role,eventRes.name]);
 for(const code of ["events.read","events.consume"])await db.query("INSERT INTO role_permissions(role_id,application_id,code) VALUES($1,$2,$3)",[role,eventRes.name,code]);
 await db.query("INSERT INTO assignments(identity_id,role_id) VALUES($1,$2)",[uid,role]);
 const producerToken=await machineToken(producer,"events.publish events.read"),operatorToken=await machineToken(operator,"events.manage events.consume events.read events.replay"),foreignToken=await machineToken(foreign,scopes.join(" ")),wrongToken=await machineToken(wrong,"events.read");
 const user=await userToken(eventRes.name,eventRes.secret,password);
 receiver=createServer(async(req,res)=>{
  let body="";for await(const chunk of req)body+=chunk;
  const kid=req.headers["x-wcp-key-id"],secret=kid==="old"?oldKey:kid==="new"?newKey:null;
  if(req.url!=="/receiver"||!secret||!verifySignature(secret,req.headers["x-wcp-timestamp"],body,req.headers["x-wcp-signature"])){res.writeHead(401);res.end();return;}
  assert.equal(req.headers.authorization,undefined);assert.equal(req.headers["content-type"],"application/cloudevents+json");
  const data=JSON.parse(body),delivery=req.headers["x-wcp-delivery-id"];
  assert.equal(delivery,data.deliveryid);assert.equal(data.tenantid,seller);assert.equal(data.source,"urn:imbria:api:"+eventRes.name);
  calls.push({id:delivery,kid});
  if(failMode==="dead"){res.writeHead(400);res.end();return;}
  if(firstFailure){firstFailure=false;res.writeHead(503);res.end();return;}
  const existing=received.get(delivery);
  if(existing)assert.deepEqual(existing,data);else received.set(delivery,data);
  if(loseAck){loseAck=false;req.socket.destroy();return;}
  res.writeHead(204);res.end();
 });
 await new Promise(resolve=>receiver.listen(0,"127.0.0.1",resolve));
 const endpoint={organizationId:seller,key:"orders",url:"http://127.0.0.1:"+receiver.address().port+"/receiver"};
 const apiEnv={...process.env,DATABASE_URL:eventsUrl,IMBRIA_ISSUER:central+"/oidc",IMBRIA_RESOURCES:JSON.stringify({[eventRes.name]:seller,[foreignRes.name]:foreignOrg}),PORT:"18098",HOST:"127.0.0.1",WCP_EVENT_ALLOW_LOOPBACK:"1",WCP_EVENT_ENDPOINTS:JSON.stringify([endpoint])};
 delete apiEnv.WCP_EVENT_SIGNING_KEYS;
 api=spawn(process.execPath,["dist/scripts/start.js","events"],{env:apiEnv,stdio:["ignore","ignore","inherit"]});await awaitReady();
 const op=(method,path,body)=>call(operatorToken,eventRes.name,method,path,body), pub=(body)=>call(producerToken,eventRes.name,"POST","/publish",body);
 const webhook=ok(await op("POST","/subscriptions",{name:"Order webhook",eventType:"order.created",mode:"webhook",endpointKey:"orders"}));
 const pull=ok(await op("POST","/subscriptions",{name:"Order inbox",eventType:"order.created",mode:"pull"}));
 assert.equal((await call(producerToken,eventRes.name,"POST","/subscriptions",{name:"no",eventType:"order.created",mode:"pull"})).status,403);
 assert.equal((await call(wrongToken,eventRes.name,"GET","/records")).status,403);
 const input={eventId:randomUUID(),type:"order.created",occurredAt:new Date().toISOString(),data:{orderRef:"synthetic-1",amount:10}};
 const event=ok(await pub(input));assert.equal(event.deliveryCount,2);assert.deepEqual(ok(await pub(input)),event);
 assert.equal((await call(foreignToken,foreignRes.name,"GET","/records/"+input.eventId)).status,404);
 assert.deepEqual(ok(await call(foreignToken,foreignRes.name,"GET","/records"),200).items,[]);
 const inbox=ok(await call(user,eventRes.name,"GET","/subscriptions/"+pull.id+"/inbox"),200).items;
 assert.equal(inbox.length,1);assert.deepEqual(inbox[0].event.data,input.data);
 const ack=()=>call(user,eventRes.name,"POST","/subscriptions/"+pull.id+"/inbox/"+inbox[0].id+"/ack",{});
 assert.deepEqual(ok(await ack()),ok(await ack()));
 await db.query("DELETE FROM role_permissions WHERE role_id=$1 AND code='events.consume'",[role]);
 assert.equal((await call(user,eventRes.name,"GET","/subscriptions/"+pull.id+"/inbox")).status,403);
 const status=async id=>ok(await op("GET","/deliveries/"+id),200);
 const web=ok(await op("GET","/deliveries?subscriptionId="+webhook.id),200).items[0];assert.equal(web.state,"pending");
 function startWorker(kid,secretHex){
  return spawn(process.execPath,["dist/scripts/event-webhook-worker.js"],{env:{...apiEnv,WCP_EVENT_WEBHOOK_ENABLED:"1",WCP_EVENT_SIGNING_KEYS:JSON.stringify([{organizationId:seller,endpointKey:"orders",keyId:kid,secretHex}])},stdio:["ignore","ignore","inherit"]});
 }
 async function wait(id,wanted){
  for(let i=0;i<160;i++){
   if(worker.exitCode!==null)throw Error("Webhook worker exited");
   const s=await status(id);if(s.state===wanted)return s;
   if(s.state==="dead"&&wanted!=="dead")throw Error(JSON.stringify(s));
   await new Promise(resolve=>setTimeout(resolve,250));
  }
  throw Error("Webhook state timeout "+wanted);
 }
 worker=startWorker("old",oldKey);
 const delivered=await wait(web.id,"delivered");assert.equal(delivered.attempts,3);
 assert.equal(received.size,1);assert.equal(calls.length,3);assert.ok(calls.every(x=>x.id===web.id&&x.kid==="old"));
 failMode="dead";
 const second=ok(await pub({...input,eventId:randomUUID(),data:{orderRef:"synthetic-2"}}));
 const web2=ok(await op("GET","/deliveries?subscriptionId="+webhook.id),200).items.find(x=>x.eventId===second.eventId);
 assert.equal((await wait(web2.id,"dead")).lastError,"http_400");
 assert.equal((await call(producerToken,eventRes.name,"POST","/deliveries/"+web2.id+"/replay",{idempotencyKey:"deny",reason:"receiver_recovered"})).status,403);
 assert.equal((await call(foreignToken,foreignRes.name,"POST","/deliveries/"+web2.id+"/replay",{idempotencyKey:"deny",reason:"receiver_recovered"})).status,404);
 await stop(worker);worker=undefined;failMode=null;
 const replay={idempotencyKey:"operator-replay",reason:"receiver_recovered"};
 const receipt=ok(await op("POST","/deliveries/"+web2.id+"/replay",replay));
 assert.deepEqual(ok(await op("POST","/deliveries/"+web2.id+"/replay",replay)),receipt);
 worker=startWorker("new",newKey);
 assert.equal((await wait(web2.id,"delivered")).replayCount,1);
 assert.equal(received.size,2);assert.equal(calls.at(-1).kid,"new");
 const audit=ok(await op("GET","/audit?subscriptionId="+webhook.id),200).items;
 assert.equal(audit.filter(x=>x.action==="delivery.replayed").length,1);assert.equal(audit.at(-1).id,receipt.auditId);
 console.log("Actual Imbria OAuth user + machine/tenant audience/permission revocation; separate native PostgreSQL Identity/Event DBs, independent Event HTTP API/worker; verified HMAC receiver, retry/lost ack, key rotation, dead replay, pull inbox and idempotent audit passed.");
}finally{
 await stop(worker);await stop(api);await iam?.close();
 if(receiver){receiver.closeAllConnections();await new Promise(r=>receiver.close(r));}
 for(const name of allocated.reverse())await admin.query("DROP DATABASE "+name);
 await admin.end();rmSync(temp,{recursive:true,force:true});
}
