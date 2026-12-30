import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { service as configuration } from "../dist/services/configuration/src/index.js";
import { service as events } from "../dist/services/events/src/index.js";
import { ConfigurationRepository } from "../dist/services/configuration/src/infrastructure/configuration-repository.js";
import { ChangeRoutes,changeEventType } from "../dist/services/configuration/src/domain/change-events.js";
import { createChangeEventWorker } from "../dist/services/configuration/src/infrastructure/change-event-worker.js";
import { CorePlatformClient,ConfigurationClient } from "../dist/packages/sdk/src/index.js";
import { withService,ORG_A,ORG_B } from "./harness.mjs";

const routeBase={organizationId:ORG_A,product:"erp",environment:"sandbox",sourceResource:"config-erp-sandbox",
 eventResource:"events-erp-sandbox",clientId:"config-event-worker",endpoint:"http://127.0.0.1:19011/"};
const issuer="http://127.0.0.1:19010/oidc";
test("configuration event routing is exact, nonproduction and metadata-only",()=>{
 const routes=new ChangeRoutes(issuer,[routeBase]);
 const scope={organizationId:ORG_A,product:"erp",environment:"sandbox",resource:routeBase.sourceResource};
 assert.equal(routes.find(scope)?.clientId,routeBase.clientId);
 for(const wrong of [{...scope,organizationId:ORG_B},{...scope,product:"crm"},{...scope,environment:"dev"},{...scope,resource:"other-source"}])assert.equal(routes.find(wrong),undefined);
 assert.equal(routes.digest(routes.routes[0]),new ChangeRoutes(issuer,[routeBase]).digest(routes.routes[0]));
 for(const change of [{clientId:"different-worker"},{endpoint:"http://127.0.0.1:19012/"},{eventResource:"other-events"},{sourceResource:"other-source"}]){
  const other=new ChangeRoutes(issuer,[{...routeBase,...change}]);
  assert.notEqual(other.digest(other.routes[0]),routes.digest(routes.routes[0]));
 }
 assert.throws(()=>new ChangeRoutes(issuer,[routeBase],true));
 for(const change of [{environment:"production"},{endpoint:"http://192.0.2.1/"},{endpoint:"https://example.invalid/path"},{endpoint:"https://u:p@example.invalid/"},{eventResource:routeBase.sourceResource},{secret:"not-an-allowed-field"}])
  assert.throws(()=>new ChangeRoutes(issuer,[{...routeBase,...change}]));
 assert.throws(()=>new ChangeRoutes(issuer,[routeBase,{...routeBase,product:"crm"}]));
});

test("configuration producer HTTP atomic revision/outbox, exact scoped OAuth relay and EventBus idempotent inbox",async()=>{
 const route={...routeBase};
 const configs=[
  {organizationId:ORG_A,product:"erp",environment:"sandbox",resource:route.sourceResource},
  {organizationId:ORG_A,product:"erp",environment:"dev",resource:"config-erp-dev"},
  {organizationId:ORG_B,product:"erp",environment:"sandbox",resource:"config-foreign-sandbox"},
 ];
 const managerPermissions=["configuration.read","configuration.manage","configuration.rollback"];
 const configTokens={
  "tenant-a":{org:ORG_A,client:"manager-a",resource:"config-admin-a",permissions:managerPermissions},
  "tenant-b":{org:ORG_B,client:"manager-b",resource:"config-admin-b",permissions:managerPermissions},
  product:{org:ORG_A,client:"product-reader",resource:route.sourceResource,permissions:["configuration.evaluate","configuration.consume"]},
 };
 const eventTokens={
  "tenant-a":{org:ORG_A,client:route.clientId,resource:route.eventResource,permissions:["events.publish"]},
  operator:{org:ORG_A,client:"events-operator",resource:"events-admin-a",permissions:["events.read","events.manage","events.consume"]},
  "tenant-b":{org:ORG_B,client:"events-foreign",resource:"events-admin-b",permissions:["events.read","events.consume"]},
 };
 const resources=tokens=>Object.fromEntries(Object.values(tokens).map(t=>[t.resource,t.org]));
 let authRequests=0,sendRequests=0,wrongTenant=false,down=false,lostAck=false,mismatchReceipt=false,eventBase;
 // Synthetic issuer verifies exact resource+permission in worker. EventBus
 // separately checks the same synthetic bearer using its own HTTP guard.
 const auth=createServer(async(req,res)=>{
  const reply=(status,data)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(data));};
  authRequests++;let body="";for await(const c of req)body+=c;
  if(req.url==="/oidc/token"){
   assert.equal(req.method,"POST");
   assert.equal(req.headers.authorization,"Basic "+Buffer.from(route.clientId+":"+("x".repeat(32))).toString("base64"));
   const params=new URLSearchParams(body);
   assert.equal(params.get("resource"),"urn:imbria:api:"+route.eventResource);
   assert.equal(params.get("scope"),"events.publish");
   return reply(200,{access_token:"tenant-a",token_type:"Bearer"});
  }
  if(req.url==="/api/v1/service/check"){
   assert.deepEqual(JSON.parse(body),{resource:route.eventResource,permission:"events.publish"});
   return reply(201,{allowed:true,organizationId:wrongTenant?ORG_B:ORG_A,
    clientId:route.clientId,audience:"urn:imbria:api:"+route.eventResource});
  }
  reply(404,{});
 });
 const target=createServer(async(req,res)=>{
  sendRequests++;
  let body="";for await(const c of req)body+=c;
  assert.equal(req.url,"/api/v1/events/publish");
  assert.equal(req.headers["x-imbria-resource"],route.eventResource);
  if(down){res.writeHead(503).end();return;}
  const response=await fetch(eventBase+req.url,{method:"POST",
   headers:{"content-type":"application/json",authorization:req.headers.authorization,"x-imbria-resource":req.headers["x-imbria-resource"]},body});
  const result=await response.json();
  if(lostAck){lostAck=false;res.destroy();return;}
  if(mismatchReceipt){result.eventId="00000000-0000-4000-8000-000000000099";}
  res.writeHead(response.status,{"content-type":"application/json"}).end(JSON.stringify(result));
 });
 await new Promise(resolve=>auth.listen(0,"127.0.0.1",resolve));
 await new Promise(resolve=>target.listen(0,"127.0.0.1",resolve));
 route.endpoint="http://127.0.0.1:"+target.address().port+"/";
 const authIssuer="http://127.0.0.1:"+auth.address().port+"/oidc";
 const old={};for(const [k,v] of Object.entries({WCP_CONFIG_PRODUCTS:JSON.stringify(configs),WCP_CONFIG_EVENT_ROUTES:JSON.stringify([route]),IMBRIA_ISSUER:authIssuer})){
  old[k]=process.env[k];process.env[k]=v;
 }
 const routing=new ChangeRoutes(authIssuer,[route]),secrets={[route.clientId]:"x".repeat(32)};
 const ref=(e="sandbox")=>"/api/v1/configuration/products/erp/environments/"+e;
 const eventPath="/api/v1/events";
 const flag=(v,k)=>({expectedVersion:v,idempotencyKey:k,enabled:true,rolloutPercent:50,allowlist:["fixture-subject"],denylist:[]});
 const setting=(v,k)=>({expectedVersion:v,idempotencyKey:k,enabled:true,type:"string",value:"fixture-private-value"});
 const good=async(r,status=201)=>{assert.equal(r.status,status,await r.clone().text());return r.json();};
 try{
  await withService(events,async ev=>{
   eventBase=ev.base;
   const sub=await good(await ev.request("POST",eventPath+"/subscriptions",{token:"operator",body:{name:"Invalidations",eventType:changeEventType,mode:"pull"}}));
   await withService(configuration,async cfg=>{
    const post=(path,body,token="tenant-a")=>cfg.request("POST",path,{body,token});
    const get=(path,token="tenant-a")=>cfg.request("GET",path,{token});
    const status=async(e="sandbox",token="tenant-a")=>good(await get(ref(e)+"/change-deliveries",token),200);
    const worker=createChangeEventWorker(cfg.db,routing,secrets);
    assert.deepEqual((await status()).counts,{pending:0,leased:0,delivered:0,dead:0});
    assert.equal((await status()).enabled,true);
    assert.equal((await status("dev")).enabled,false);
    assert.equal((await get(ref()+"/change-deliveries","product")).status,403);
    assert.equal((await status("sandbox","tenant-b")).enabled,false);
    // A real failed outbox insert rolls back both revision and head.
    await cfg.db.query("ALTER TABLE configuration_change_outbox ADD CONSTRAINT fixture_outbox_fail CHECK(false) NOT VALID");
    assert.equal((await post(ref()+"/flags/fixture-flag/revisions",flag(0,"fail"))).status,409);
    await cfg.db.query("ALTER TABLE configuration_change_outbox DROP CONSTRAINT fixture_outbox_fail");
    assert.equal((await cfg.db.query("SELECT count(*)::text AS n FROM configuration_revisions"))[0].n,"0");
    // An existing revision from an API running with no configured route must
    // survive subsequent opt-in, never become a historical publication.
    const historical=new ConfigurationRepository(cfg.db);
    const historicalScope={organizationId:ORG_A,product:"erp",environment:"sandbox",resource:route.sourceResource};
    await historical.set({organizationId:ORG_A,resource:"config-admin-a",kind:"machine",clientId:"manager-a"},
     historicalScope,"flag","pre-opt-in",{expectedVersion:0,idempotencyKey:"historical",
      definition:{enabled:true,rolloutPercent:50,allowlist:[],denylist:[]}});
    assert.equal((await status()).counts.pending,0);
    assert.equal((await good(await get(ref()+"/flags/pre-opt-in/history"),200)).items.length,1);
    const first=await good(await post(ref()+"/flags/fixture-flag/revisions",flag(0,"first")));
    assert.deepEqual(await good(await post(ref()+"/flags/fixture-flag/revisions",flag(0,"first"))),first);
    assert.equal((await post(ref()+"/flags/fixture-flag/revisions",flag(1,"first"))).status,409);
    await good(await post(ref()+"/flags/fixture-flag/revisions",flag(1,"update")));
    await good(await post(ref()+"/flags/fixture-flag/rollback",{expectedVersion:2,targetVersion:1,idempotencyKey:"rollback",reason:"release_rollback"}));
    await good(await post(ref()+"/settings/fixture-setting/revisions",setting(0,"setting")));
    await good(await post(ref("dev")+"/flags/fixture-dev/revisions",flag(0,"dev")));
    await good(await post(ref()+"/flags/fixture-other/revisions",flag(0,"other"),"tenant-b"));
    assert.deepEqual((await status()).counts,{pending:4,leased:0,delivered:0,dead:0});
    assert.equal((await status("sandbox","tenant-b")).counts.pending,0);
    // Four stable events: one claim fails transiently, lost ACK is received
    // but response connection dropped; concurrent workers drain remaining rows.
    down=true;assert.equal(await worker.tick(),1);down=false;
    assert.equal((await status()).counts.pending,4);
    await cfg.db.query("UPDATE configuration_change_outbox SET available_at=now()");
    lostAck=true;assert.equal(await worker.tick(),1);
    assert.equal((await status()).counts.pending,4);
    assert.equal((await good(await ev.request("GET",eventPath+"/records",{token:"operator"}),200)).items.length,1);
    await cfg.db.query("UPDATE configuration_change_outbox SET available_at=now()");
    await Promise.all([worker.tick(),worker.tick()]);
    while((await status()).counts.pending>0)assert.equal(await worker.tick(),1);
    assert.equal((await status()).counts.delivered,4);
    const inbox=await good(await ev.request("GET",eventPath+"/subscriptions/"+sub.id+"/inbox",{token:"operator"}),200);
    assert.equal(inbox.items.length,4);
    assert.equal(new Set(inbox.items.map(x=>x.eventId)).size,4);
    assert.ok(inbox.items.some(x=>x.event.data.action==="rollback"&&x.event.data.version===3));
    for(const entry of inbox.items){
     assert.deepEqual(Object.keys(entry.event.data).sort(),["action","environment","kind","product","version"]);
     assert.equal(entry.event.data.product,"erp");assert.equal(entry.event.data.environment,"sandbox");assert.equal(entry.event.source,route.eventResource);
    }
    const raw=JSON.stringify(inbox);
    for(const forbidden of ["fixture-private-value","fixture-subject","fixture-setting","fixture-flag","release_rollback","manager-a","config-erp-sandbox"])
     assert.ok(!raw.includes(forbidden),"Metadata leak");
    assert.equal((await ev.request("GET",eventPath+"/subscriptions/"+sub.id+"/inbox",{token:"tenant-b"})).status,404);
    await good(await ev.request("POST",eventPath+"/subscriptions/"+sub.id+"/inbox/"+inbox.items[0].id+"/ack",{token:"operator",body:{}}));
    // Worker cannot redirect an existing queued row even if valid route/credentials change.
    await good(await post(ref()+"/flags/fixture-rebound/revisions",flag(0,"rebound")));
    const changed=createChangeEventWorker(cfg.db,new ChangeRoutes(authIssuer,[{...route,endpoint:"http://127.0.0.1:9/"}]),secrets);
    const before=[authRequests,sendRequests];assert.equal(await changed.tick(),1);
    assert.deepEqual([authRequests,sendRequests],before);assert.equal((await status()).counts.dead,1);
    await good(await post(ref()+"/flags/fixture-cross/revisions",flag(0,"cross")));
    wrongTenant=true;const writes=sendRequests;assert.equal(await worker.tick(),1);wrongTenant=false;
    assert.equal(sendRequests,writes);assert.equal((await status()).counts.dead,2);
    // Expired claimed lease and fenced completion, bounded retries and invalid receipt.
    await good(await post(ref()+"/flags/fixture-expired/revisions",flag(0,"expired")));
    await cfg.db.query("UPDATE configuration_change_outbox SET state='leased',lease_id='00000000-0000-4000-8000-000000000033',lease_until=now()-interval '1 second',attempts=7 WHERE state='pending'");
    mismatchReceipt=true;assert.equal(await worker.tick(),1);mismatchReceipt=false;
    assert.equal((await status()).counts.dead,3);
    const [dead]=await cfg.db.query("SELECT attempts,last_error FROM configuration_change_outbox WHERE key='fixture-expired'");
    assert.deepEqual(dead,{attempts:8,last_error:"invalid_receipt"});
    assert.equal(await worker.tick(),0);
    const sdk=new ConfigurationClient(new CorePlatformClient({baseUrl:cfg.base+"/",resource:"config-admin-a",token:async()=>"tenant-a",allowLoopbackHttp:true}));
    assert.deepEqual(await sdk.changeStatus("erp","sandbox"),await status());
   },{tokens:configTokens,resources:resources(configTokens)});
  },{tokens:eventTokens,resources:resources(eventTokens)});
 }finally{
  for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}
  for(const s of [auth,target]){s.closeAllConnections();await new Promise(resolve=>s.close(resolve));}
 }
});
