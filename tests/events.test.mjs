import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomBytes,randomUUID } from "node:crypto";
import { service } from "../dist/services/events/src/index.js";
import { EventBus } from "../dist/services/events/src/application/event-bus.js";
import { signature,verifySignature } from "../dist/services/events/src/domain/events.js";
import { WebhookRegistry,SigningRegistry,validateEndpointUrl,isPublicIPv4 } from "../dist/services/events/src/infrastructure/webhook-config.js";
import { selectPublicAddress,classifyStatus } from "../dist/services/events/src/infrastructure/webhook-transport.js";
import { createWebhookWorker } from "../dist/services/events/src/infrastructure/worker.js";
import { withService,ORG_A,ORG_B } from "./harness.mjs";

test("Event application use case depends on ports and blocks unknown endpoint before persistence",async()=>{
 const writes=[];
 const actor={organizationId:ORG_A,kind:"machine",clientId:"operator",resource:"events-a"};
 const bus=new EventBus({createSubscription:async(a,input,digest)=>{writes.push({a,input,digest});return {id:"fixture"};}},{
  digestFor:(org,key)=>org===ORG_A&&key==="allowed"?"verified-digest":undefined,
  keysFor:org=>org===ORG_A?[{key:"allowed"}]:[],
 });
 assert.deepEqual(bus.endpointAliases(actor),{items:[{key:"allowed"}]});
 const hook={name:"webhook",eventType:"order.created",mode:"webhook",endpointKey:"unknown"};
 assert.throws(()=>bus.createSubscription(actor,hook));
 assert.equal(writes.length,0);
 await bus.createSubscription(actor,{...hook,endpointKey:"allowed"});
 await bus.createSubscription(actor,{name:"pull",eventType:"order.created",mode:"pull"});
 assert.deepEqual(writes.map(x=>x.digest),["verified-digest",null]);
});
test("webhook URL/DNS/signature policy rejects local, reserved, credentialed and redirected destinations",()=>{
 for(const address of ["127.0.0.1","10.0.0.8","169.254.169.254","172.16.0.1","192.168.3.1","100.64.1.1","198.18.0.1","192.0.2.1","203.0.113.1","224.0.0.1","::1","::ffff:127.0.0.1"])assert.equal(isPublicIPv4(address),false,address);
 assert.equal(isPublicIPv4("8.8.8.8"),true);
 assert.throws(()=>selectPublicAddress([{address:"8.8.8.8",family:4},{address:"127.0.0.1",family:4}]));
 assert.throws(()=>selectPublicAddress([]));
 for(const url of ["http://example.com/webhook","https://127.0.0.1/","https://a.internal/","https://name:secret@example.com/h","https://example.com/a?redirect=x","https://example.com/a#x","https://example.com:8443/h","https://example.com/%2e%2e/h"])
  assert.throws(()=>validateEndpointUrl(url,false),undefined,url);
 assert.equal(validateEndpointUrl("https://example.com/webhook",false).href,"https://example.com/webhook");
 assert.throws(()=>validateEndpointUrl("http://127.0.0.1:32123/h",false));
 assert.equal(validateEndpointUrl("http://127.0.0.1:32123/h",true).hostname,"127.0.0.1");
 assert.throws(()=>validateEndpointUrl("http://localhost:32123/h",true));
 assert.deepEqual(classifyStatus(302),{ok:false,retry:false,code:"http_302"});
 assert.deepEqual(classifyStatus(429),{ok:false,retry:true,code:"http_429"});
 const key=randomBytes(32).toString("hex"),now=Date.now(),ts=String(Math.floor(now/1000)),body='{"id":"fixture"}',mac=signature(key,ts,body);
 assert.equal(verifySignature(key,ts,body,mac,now),true);
 assert.equal(verifySignature(key,ts,body+" ",mac,now),false);
 assert.equal(verifySignature(key,ts,body,mac,now+301000),false);
 assert.equal(verifySignature(key,ts,body,mac.slice(0,-1),now),false);
});
test("event bus: atomic publish, tenant inbox/receipt, signed webhook lease/retry/rotation, dead replay and disable", async()=>{
 const ROOT="/api/v1/events", oldKey=randomBytes(32).toString("hex"),newKey=randomBytes(32).toString("hex"),foreignKey=randomBytes(32).toString("hex"),received=new Map(),calls=[];
 let fail=null,loseAck=false,redirectTarget=0;
 const server=createServer(async(req,res)=>{
  if(req.url==="/redirect-target"){redirectTarget++;res.end();return;}
  let body="";for await(const chunk of req)body+=chunk;
  const kid=req.headers["x-wcp-key-id"],timestamp=req.headers["x-wcp-timestamp"],mac=req.headers["x-wcp-signature"],deliveryId=req.headers["x-wcp-delivery-id"];
  const secret=kid==="old"?oldKey:kid==="new"?newKey:null;
  if(!secret||!verifySignature(secret,timestamp,body,mac)){res.writeHead(401);res.end();return;}
  assert.equal(req.headers["content-type"],"application/cloudevents+json");
  assert.equal(req.headers.authorization,undefined);
  const event=JSON.parse(body);
  assert.equal(event.deliveryid,deliveryId);
  assert.equal(event.specversion,"1.0");assert.equal(event.source,"urn:imbria:api:events-a");
  assert.equal(event.tenantid,ORG_A);
  calls.push({path:req.url,kid,deliveryId,event});
  if(fail===302){res.writeHead(302,{location:"/redirect-target"});res.end();return;}
  if(fail){res.writeHead(fail);res.end();return;}
  const existing=received.get(deliveryId);
  if(existing)assert.deepEqual(existing,event);
  else received.set(deliveryId,event);
  if(loseAck){loseAck=false;req.socket.destroy();return;}
  res.writeHead(204);res.end();
 });
 await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
 const origin="http://127.0.0.1:"+server.address().port;
 const endpoints=[
  {organizationId:ORG_A,key:"orders",url:origin+"/hook"},
  {organizationId:ORG_B,key:"foreign",url:origin+"/foreign"},
 ];
 const cfg=new WebhookRegistry(endpoints,true);
 const keys=(kid,secret,config=cfg)=>new SigningRegistry([
  {organizationId:ORG_A,endpointKey:"orders",keyId:kid,secretHex:secret},
  {organizationId:ORG_B,endpointKey:"foreign",keyId:kid,secretHex:foreignKey},
 ],config);
 const previous=[process.env.WCP_EVENT_ENDPOINTS,process.env.WCP_EVENT_ALLOW_LOOPBACK];
 process.env.WCP_EVENT_ENDPOINTS=JSON.stringify(endpoints);process.env.WCP_EVENT_ALLOW_LOOPBACK="1";
 try{
  await withService(service,async({request,db,deny,setIdentityDown})=>{
   const pub=(body,token="tenant-a")=>request("POST",ROOT+"/publish",{body,token});
   const sub=(body,token="tenant-a")=>request("POST",ROOT+"/subscriptions",{body,token});
   const read=async(r,status=201)=>{assert.equal(r.status,status,await r.clone().text());return r.json();};
   const get=(path,token="tenant-a")=>request("GET",ROOT+path,{token});
   const list=async(path)=>(await read(await get(path),200)).items;
   assert.deepEqual(await list("/endpoints"),[{key:"orders"}]);
   assert.deepEqual((await read(await get("/endpoints","tenant-b"),200)).items,[{key:"foreign"}]);
   assert.equal((await sub({name:"foreign hook",eventType:"order.created",mode:"webhook",endpointKey:"foreign"})).status,400);
   assert.equal((await sub({name:"bad",eventType:"order.created",mode:"webhook",endpointKey:"orders",url:"http://example.invalid"})).status,400);
   deny("tenant-a2","events.manage");
   assert.equal((await sub({name:"deny",eventType:"order.created",mode:"pull"},"tenant-a2")).status,403);
   const p={eventId:randomUUID(),type:"order.created",occurredAt:new Date().toISOString(),data:{amount:50,orderRef:"order-1"}};
   const old=await read(await pub(p));assert.equal(old.deliveryCount,0);
   const pull=await read(await sub({name:"pull",eventType:"order.created",mode:"pull"}));
   const hook=await read(await sub({name:"hook",eventType:"order.created",mode:"webhook",endpointKey:"orders"}));
   assert.equal((await sub({name:"duplicate webhook",eventType:"order.created",mode:"webhook",endpointKey:"orders"})).status,409);
   const alien=await read(await sub({name:"alien",eventType:"order.created",mode:"pull"},"tenant-b"));
   await read(await sub({name:"unrelated",eventType:"order.cancelled",mode:"pull"}));
   assert.equal((await list("/deliveries")).length,0,"no historical replay/backfill");
   assert.equal((await pub({...p,organizationId:ORG_B})).status,400);
   assert.equal((await pub({...p,eventId:randomUUID(),data:{content:"x".repeat(17000)}})).status,400);
   assert.equal((await pub({...p,eventId:randomUUID(),data:{constructor:{bad:1}}})).status,400);
   let deep={leaf:true};for(let depth=0;depth<200;depth++)deep={nested:deep};
   assert.equal((await pub({...p,eventId:randomUUID(),data:deep})).status,400);
   assert.equal((await get("/records?after=not-a-number")).status,400);

   await db.query("ALTER TABLE event_deliveries ADD CONSTRAINT event_fixture_failure CHECK(false) NOT VALID");
   const rolled={...p,eventId:randomUUID()};
   assert.equal((await pub(rolled)).status,409);
   await db.query("ALTER TABLE event_deliveries DROP CONSTRAINT event_fixture_failure");
   assert.equal((await get("/records/"+rolled.eventId)).status,404);
   const event={...p,eventId:randomUUID()};
   const [created,retry]=await Promise.all([pub(event).then(r=>read(r)),pub({...event,data:{orderRef:"order-1",amount:50}}).then(r=>read(r))]);
   assert.deepEqual(created,retry);assert.equal(created.deliveryCount,2);
   assert.equal((await pub({...event,data:{changed:true}})).status,409);
   assert.equal((await pub(event,"tenant-a2")).status,409);
   assert.equal((await get("/records/"+event.eventId,"tenant-b")).status,404);
   assert.equal((await list("/records")).length,2);
   const firstPage=await read(await get("/records?limit=1"),200);assert.ok(firstPage.nextCursor);
   assert.equal((await read(await get("/records?limit=1&after="+firstPage.nextCursor),200)).items.length,1);
   const inbox=await list("/subscriptions/"+pull.id+"/inbox");assert.equal(inbox.length,1);
   assert.equal(inbox[0].event.eventId,event.eventId);assert.deepEqual(inbox[0].event.data,p.data);
   assert.equal((await get("/subscriptions/"+pull.id+"/inbox","tenant-b")).status,404);
   assert.equal((await get("/subscriptions/"+hook.id+"/inbox")).status,409);
   const ack=(token="tenant-a",sid=pull.id)=>request("POST",ROOT+"/subscriptions/"+sid+"/inbox/"+inbox[0].id+"/ack",{body:{},token});
   assert.equal((await ack("tenant-b",alien.id)).status,404);
   const acks=await Promise.all([ack().then(r=>read(r)),ack().then(r=>read(r))]);assert.deepEqual(acks[0],acks[1]);
   assert.equal((await ack("tenant-a2")).status,409);
   assert.equal((await list("/subscriptions/"+pull.id+"/inbox")).length,0);
   assert.equal((await db.query("SELECT count(*)::text AS count FROM event_inbox_receipts"))[0].count,"1");
   const web=(await list("/deliveries?subscriptionId="+hook.id))[0];
   const status=async id=>read(await get("/deliveries/"+id),200);
   const worker=createWebhookWorker(db,cfg,keys("old",oldKey));
   loseAck=true;
   assert.deepEqual((await Promise.all([worker.tick(),worker.tick()])).sort(),[0,1]);
   assert.equal((await status(web.id)).state,"pending");assert.equal(received.size,1);
   await db.query("UPDATE event_deliveries SET available_at=now()-interval '1 second' WHERE id=$1",[web.id]);
   const rotated=createWebhookWorker(db,cfg,keys("new",newKey));
   assert.equal(await rotated.tick(),1);assert.equal((await status(web.id)).state,"delivered");
   assert.equal(received.size,1);assert.equal(calls.length,2);assert.deepEqual(calls.map(x=>x.kid),["old","new"]);
   const next=await read(await pub({...p,eventId:randomUUID()}));assert.equal(next.deliveryCount,2);
   const web2=(await list("/deliveries?subscriptionId="+hook.id)).find(x=>x.eventId===next.eventId);
   fail=302;assert.equal(await rotated.tick(),1);
   assert.equal((await status(web2.id)).lastError,"http_302");assert.equal(redirectTarget,0);
   const replay=(id,key,reason="receiver_recovered",token="tenant-a")=>request("POST",ROOT+"/deliveries/"+id+"/replay",{token,body:{idempotencyKey:key,reason}});
   assert.equal((await replay(web2.id,"foreign","receiver_recovered","tenant-b")).status,404);
   deny("tenant-a2","events.replay");assert.equal((await replay(web2.id,"deny","receiver_recovered","tenant-a2")).status,403);
   const r1=await read(await replay(web2.id,"replay-first")),r2=await read(await replay(web2.id,"replay-first"));assert.deepEqual(r1,r2);
   assert.equal((await replay(web2.id,"replay-first","operator_reviewed")).status,409);
   assert.equal((await replay(web2.id,"second-pending")).status,409);
   fail=null;assert.equal(await rotated.tick(),1);assert.equal((await status(web2.id)).state,"delivered");assert.equal(received.size,2);
   const audit=await list("/audit?subscriptionId="+hook.id);assert.equal(audit.filter(x=>x.action==="delivery.replayed").length,1);assert.equal(audit.at(-1).id,r1.auditId);
   const third=await read(await pub({...p,eventId:randomUUID()}));
   const web3=(await list("/deliveries?subscriptionId="+hook.id)).find(x=>x.eventId===third.eventId);
   const changedCfg=new WebhookRegistry([{...endpoints[0],url:origin+"/changed"},endpoints[1]],true);
   const altered=createWebhookWorker(db,changedCfg,keys("new",newKey,changedCfg));
   const before=calls.length;assert.equal(await altered.tick(),1);assert.equal((await status(web3.id)).lastError,"target_changed");assert.equal(calls.length,before);
   await read(await replay(web3.id,"replay-restored","configuration_restored"));
   // Expired lease is reclaimed, retaining original signed delivery ID.
   await db.query("UPDATE event_deliveries SET state='leased',lease_id=$2,lease_until=now()-interval '1 second',attempts=1,total_attempts=total_attempts+1 WHERE id=$1",[web3.id,randomUUID()]);
   assert.equal(await rotated.tick(),1);assert.equal((await status(web3.id)).state,"delivered");assert.equal((await status(web3.id)).attempts,2);
   const fourth=await read(await pub({...p,eventId:randomUUID()}));
   const web4=(await list("/deliveries?subscriptionId="+hook.id)).find(x=>x.eventId===fourth.eventId);
   fail=503;
   await db.query("UPDATE event_deliveries SET attempts=7,total_attempts=7 WHERE id=$1",[web4.id]);
   assert.equal(await rotated.tick(),1);assert.equal((await status(web4.id)).state,"dead");
   // Exhaust bounded replay generations, leaving the dead row auditable.
   for(let i=0;i<3;i++){
    await read(await replay(web4.id,"manual-"+i));
    await db.query("UPDATE event_deliveries SET attempts=7,total_attempts=total_attempts+7 WHERE id=$1",[web4.id]);
    assert.equal(await rotated.tick(),1);assert.equal((await status(web4.id)).state,"dead");
   }
   assert.equal((await replay(web4.id,"too-many")).status,409);
   assert.equal((await status(web4.id)).totalAttempts,32);
   const fifth=await read(await pub({...p,eventId:randomUUID()}));
   const web5=(await list("/deliveries?subscriptionId="+hook.id)).find(x=>x.eventId===fifth.eventId);
   assert.equal((await read(await request("POST",ROOT+"/subscriptions/"+hook.id+"/disable",{body:{}}))).enabled,false);
   assert.equal((await status(web5.id)).lastError,"subscription_disabled");assert.equal(await rotated.tick(),0);
   assert.equal((await replay(web5.id,"disabled-replay")).status,409);
   assert.equal((await read(await pub({...p,eventId:randomUUID()}))).deliveryCount,1);
   setIdentityDown(true);assert.equal((await get("/records")).status,503);
  });
 }finally{
  for(const [i,k] of ["WCP_EVENT_ENDPOINTS","WCP_EVENT_ALLOW_LOOPBACK"].entries()){
   if(previous[i]===undefined)delete process.env[k];else process.env[k]=previous[i];
  }
  server.closeAllConnections();await new Promise(resolve=>server.close(resolve));
 }
});
