import test from "node:test";
import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {withService} from "./harness.mjs";
import {createCapabilityClient} from "../dist/packages/sdk/src/server.js";
import {createCoreBffClient,CoreBffError} from "../dist/packages/sdk/src/bff.js";
const cases={
 notification:{read:(c)=>c.notification.templates(),permission:"notification.templates.read",write:async c=>{const x=await c.notification.createTemplate({code:"sdk-fixture",channel:"push",body:"SDK fixture"});assert.equal(x.version,1);}},
 gateway:{read:c=>c.gateway.routes(),permission:"gateway.read"},
 files:{read:c=>c.files.list(),permission:"files.read",write:async c=>{const x=await c.files.upload({filename:"fixture.txt",contentType:"text/plain",base64:Buffer.from("SDK fixture").toString("base64"),idempotencyKey:"sdk-file"});assert.equal((await c.files.info(x.id)).id,x.id);}},
 audit:{read:c=>c.audit.list(),permission:"audit.read",write:async c=>{const x=await c.audit.ingest({eventId:randomUUID(),source:"sdk",action:"sdk.fixture",category:"operation",severity:"info",outcome:"success",occurredAt:new Date().toISOString()});assert.equal(x.replayed,false);}},
 workflow:{read:c=>c.workflow.definitions(),permission:"workflow.read",write:async c=>{const x=await c.workflow.define({key:"sdk-fixture",version:1,name:"SDK fixture",initial:"start",states:[{id:"start",terminal:false,transitions:[{action:"finish",to:"done",kind:"manual"}]},{id:"done",terminal:true,transitions:[]}]});assert.equal(x.key,"sdk-fixture");}},
 payment:{read:c=>c.payment.intents(),permission:"payment.read",write:async c=>{const x=await c.payment.createSandboxIntent({idempotencyKey:"sdk-payment",amount:"100",currency:"IRR",reference:"fixture"});assert.equal(x.mode,"sandbox");assert.equal((await c.payment.intent(x.id)).status,"pending");}},
 billing:{read:c=>c.billing.plans(),permission:"billing.read",write:async c=>{const x=await c.billing.createPlan({code:"sdk-plan",version:1,name:"SDK plan",price:"0",currency:"IRR",periodDays:30,quotas:{calls:"10"}});assert.equal(x.price,"0");}},
 ticketing:{read:c=>c.ticketing.tickets(),permission:"ticketing.read",write:async c=>{const x=await c.ticketing.createTicket({idempotencyKey:"sdk-ticket",title:"SDK fixture",message:"Synthetic ticket"});assert.equal(x.duplicate,false);assert.equal((await c.ticketing.ticket(x.ticket.id)).title,"SDK fixture");}},
 events:{read:c=>c.events.records(),permission:"events.read",write:async c=>{const x=await c.events.publish({eventId:randomUUID(),type:"sdk.fixture",occurredAt:new Date().toISOString(),data:{fixture:true}});assert.equal(x.deliveryCount,0);assert.equal((await c.events.record(x.eventId)).data.fixture,true);}},
};
const items=x=>Array.isArray(x)?x:x.items;
for(const [service,c] of Object.entries(cases)){
 test("typed SDK real "+service+" HTTP, tenant and scope check",async()=>{
  const {service:def}=await import("../dist/services/"+service+"/src/index.js");
  await withService(def,async({base,deny})=>{
   const client=(tenant,token="tenant-"+tenant)=>createCapabilityClient({[service]:{baseUrl:base,allowLoopbackHttp:true,resource:service+"-"+tenant,token:async()=>token}});
   const a=client("a"),b=client("b");
   assert.deepEqual(items(await c.read(a)),[]);
   if(c.write){await c.write(a);assert.equal(items(await c.read(a)).length,1);}
   assert.deepEqual(items(await c.read(b)),[]);
   await assert.rejects(c.read(client("b","tenant-a")),e=>[401,403].includes(e.status));
   deny("tenant-a",c.permission);
   await assert.rejects(c.read(a),e=>e.status===403);
  });
 });
}
test("browser SDK: explicit BFF path, no central credential headers, redacted error and abort",async()=>{
 const calls=[];const config={origin:"http://127.0.0.1:8123",transport:async(url,init)=>{calls.push({url,init});return new Response(JSON.stringify({items:[],nextCursor:null}),{headers:{"content-type":"application/json"}});}};
 const client=createCoreBffClient(config);await client.events.records({limit:5});await client.billing.createPlan({code:"fixture",version:1,name:"fixture",price:"0",currency:"IRR",periodDays:30,quotas:{calls:"1"}});
 assert.equal(calls[0].url,config.origin+"/bff/api/events/records?limit=5");
 assert.equal(calls[0].init.credentials,"same-origin");
 assert.equal(calls[1].init.headers.authorization,undefined);
 assert.equal(calls[1].init.headers["x-imbria-resource"],undefined);
 const denied=createCoreBffClient({...config,transport:async()=>new Response("SECRET",{status:403})});
 await assert.rejects(denied.events.records(),e=>e instanceof CoreBffError&&e.status===403&&!e.message.includes("SECRET"));
 const controller=new AbortController();controller.abort();
 const cancelled=createCoreBffClient({...config,transport:async(_url,init)=>{init.signal.throwIfAborted();}});
 await assert.rejects(cancelled.events.records({},controller.signal),e=>e.code==="aborted");
});
