import {createCapabilityClient} from "../dist/packages/sdk/src/server.js";
import { test } from "node:test";
import assert from "node:assert/strict";
import { service } from "../dist/services/configuration/src/index.js";
import { CorePlatformClient,ConfigurationClient } from "../dist/packages/sdk/src/index.js";
import { cohort,evaluateFlag,nonSecretKey,nonSecretText } from "../dist/services/configuration/src/domain/configuration.js";
import { ConfiguredProductRegistry } from "../dist/services/configuration/src/infrastructure/product-registry.js";
import { ConfigurationService } from "../dist/services/configuration/src/application/configuration-service.js";
import { ConfigurationRepository } from "../dist/services/configuration/src/infrastructure/configuration-repository.js";
import { withService,ORG_A,ORG_B } from "./harness.mjs";

const root="/api/v1/configuration";
const scope=(org,product,environment,resource)=>({organizationId:org,product,environment,resource});
const scopes=[
 scope(ORG_A,"erp","dev","config-erp-dev"),scope(ORG_A,"erp","sandbox","config-erp-sandbox"),
 scope(ORG_A,"erp","production","config-erp-production"),scope(ORG_A,"warehouse","sandbox","config-warehouse-sandbox"),
 scope(ORG_B,"erp","sandbox","config-foreign-sandbox"),
];
const adminPermissions=["configuration.read","configuration.manage","configuration.rollback"];
const productPermissions=["configuration.evaluate","configuration.consume"];
const actor=(org,resource,client,permissions,subject)=>({org,resource,client,permissions,...(subject?{subject}:{})});
const tokens={
 "tenant-a":actor(ORG_A,"config-admin-a","admin-machine",adminPermissions),
 "tenant-a2":actor(ORG_A,"config-admin-a","admin-machine-2",adminPermissions),
 "tenant-b":actor(ORG_B,"config-admin-b","foreign-manager",adminPermissions),
 "dev":actor(ORG_A,scopes[0].resource,"dev-machine",productPermissions),
 "sandbox":actor(ORG_A,scopes[1].resource,"sandbox-machine",productPermissions),
 "production":actor(ORG_A,scopes[2].resource,"production-machine",productPermissions),
 "warehouse":actor(ORG_A,scopes[3].resource,"warehouse-machine",productPermissions),
 "foreign":actor(ORG_B,scopes[4].resource,"foreign-machine",productPermissions),
 "user":actor(ORG_A,scopes[1].resource,scopes[1].resource,productPermissions,"10000000-0000-4000-8000-000000000001"),
};
const resources=Object.fromEntries(Object.values(tokens).map(t=>[t.resource,t.org]));
const ref=(p="erp",e="sandbox")=>root+"/products/"+p+"/environments/"+e;
const flags=(key,p,e)=>ref(p,e)+"/flags/"+key;
const settings=(key,p,e)=>ref(p,e)+"/settings/"+key;
const flagBody=(expectedVersion,idempotencyKey,enabled=true,rolloutPercent=100,extra={})=>({expectedVersion,idempotencyKey,enabled,rolloutPercent,allowlist:[],denylist:[],...extra});
const setBody=(expectedVersion,idempotencyKey,type,value,enabled=true)=>({expectedVersion,idempotencyKey,type,value,enabled});
test("pure flag cohort is stable, monotonic and environment-scoped; no credential keys or types",()=>{
 const s=scopes[1],set=(percent,id)=>evaluateFlag(s,"orders-ui",{kind:"flag",version:1,definition:{enabled:true,rolloutPercent:percent,allowlist:[],denylist:[]}},id,{});
 const subjects=Array.from({length:1000},(_,i)=>"fixture-"+i);
 assert.ok(subjects.every(id=>!set(25,id).enabled||set(75,id).enabled));
 assert.ok(subjects.every(id=>set(0,id).enabled===false&&set(100,id).enabled===true));
 const n=subjects.filter(id=>set(25,id).enabled).length;assert.ok(n>190&&n<310,n);
 assert.ok(subjects.every(id=>set(50,id).bucket===cohort(s,"orders-ui",id)));
 assert.ok(subjects.some(id=>cohort(s,"orders-ui",id)!==cohort(scopes[0],"orders-ui",id)));
 assert.throws(()=>new ConfiguredProductRegistry([s,{...s,environment:"dev"}]));
 assert.throws(()=>new ConfiguredProductRegistry([s,{...s,resource:"changed-resource"}]));
 for(const k of ["api-key","auth.token","smtp.password","connection_string","private-key","client-secret"])assert.equal(nonSecretKey(k),false,k);
 assert.equal(nonSecretKey("shipping.limit"),true);
 for(const v of ["Bearer example-token","password=anything","postgresql://user:pass@localhost/db","https://example.com?a=123","A".repeat(48),"-----BEGIN PRIVATE KEY-----"])assert.equal(nonSecretText(v),false,v);
 assert.equal(nonSecretText("https://example.com/catalog"),true);
});
test("typed SDK rejects malformed/scope-mismatched responses and defaults feature decisions closed",async()=>{
 const sdk=new ConfigurationClient({json:async()=>({product:"other",environment:"sandbox",key:"feature",version:1,enabled:true,reason:"enabled",bucket:50})});
 assert.equal(await sdk.isEnabled("erp","sandbox","feature",{subjectRef:"person-a"}),false);
 await assert.rejects(sdk.evaluate("erp","sandbox","feature"),/scope mismatch/);
 const malformed=new ConfigurationClient({json:async()=>({product:"erp",environment:"sandbox",key:"feature",version:1,enabled:true,reason:"disabled"})});
 assert.equal(await malformed.isEnabled("erp","sandbox","feature"),false);
 const wrongValue=new ConfigurationClient({json:async()=>({product:"erp",environment:"sandbox",key:"size",version:1,found:true,type:"integer",value:"999"})});
 assert.equal(await wrongValue.valueOrDefault("erp","sandbox","size","integer",20),20);
 await assert.rejects(wrongValue.valueOrDefault("erp","sandbox","size","integer","20"));
 let calls=0;
 const path=new ConfigurationClient({json:async()=>{calls++;return {};}});
 await assert.rejects(path.evaluate("../bad","sandbox","feature"));
 assert.equal(calls,0);
});
test("configuration HTTP revision/rollback, exact typed settings, live tenant and product-environment authorization", async()=>{
 const old=process.env.WCP_CONFIG_PRODUCTS;process.env.WCP_CONFIG_PRODUCTS=JSON.stringify(scopes);
 try{
  await withService(service,async({request,base,db,deny,setIdentityDown})=>{
   const get=(path,token="tenant-a",headers)=>request("GET",path,{token,headers});
   const post=(path,body,token="tenant-a",headers)=>request("POST",path,{body,token,headers});
   const good=async(r,status=201)=>{assert.equal(r.status,status,await r.clone().text());return r.json();};
   const evaluate=(key,token="sandbox",input={subjectRef:"person-a"},p,e)=>post(flags(key,p,e)+"/evaluate",input,token);
   const preview=(key,input,p,e)=>post(flags(key,p,e)+"/preview",input);
   const rev=(key,body,p,e,token="tenant-a")=>post(flags(key,p,e)+"/revisions",body,token);
   const value=(key,token="sandbox",p,e)=>get(settings(key,p,e)+"/value",token);
   const setting=(key,body,p,e,token="tenant-a")=>post(settings(key,p,e)+"/revisions",body,token);
   const rollback=(key,kind,body,p,e,token="tenant-a")=>post(ref(p,e)+"/"+kind+"/"+key+"/rollback",body,token);
   const products=await good(await get(root+"/products"),200);assert.equal(products.items.length,4);
   assert.ok(products.items.every(s=>s.resource!=="config-foreign-sandbox"));
   assert.equal((await good(await get(root+"/products","tenant-b"),200)).items.length,1);
   assert.equal((await get(root+"/products","sandbox")).status,403);
   assert.equal((await good(await evaluate("not-defined"))).enabled,false);
   assert.equal((await good(await evaluate("not-defined"))).reason,"missing");
   assert.equal((await good(await value("not-defined"),200)).found,false);
   assert.equal((await evaluate("key","dev")).status,403);
   assert.equal((await evaluate("key","warehouse")).status,403);
   assert.equal((await evaluate("key","production")).status,403);
   assert.equal((await evaluate("key","tenant-a")).status,403);
   assert.equal((await post(flags("key")+"/evaluate",{subjectRef:"person-a"},"dev",{"x-imbria-resource":scopes[1].resource})).status,403);
   assert.equal((await rev("key",flagBody(0,"no"),"erp","sandbox","sandbox")).status,403);
   assert.equal((await get(ref()+"/flags","sandbox")).status,403);
   assert.equal((await rev("key",flagBody(0,"bad"),"erp","invalid")).status,400);
   assert.equal((await rev("key",flagBody(0,"bad"),"unknown","sandbox")).status,404);
   assert.equal((await rev("key",{...flagBody(0,"forged"),organizationId:ORG_B})).status,400);

   // Verify first binding/head + revision are atomic, with a test-only fault.
   await db.query("ALTER TABLE configuration_revisions ADD CONSTRAINT config_fixture_fail CHECK(false) NOT VALID");
   assert.equal((await rev("fault",flagBody(0,"create-fault"))).status,409);
   await db.query("ALTER TABLE configuration_revisions DROP CONSTRAINT config_fixture_fail");
   assert.equal((await db.query("SELECT count(*)::text AS count FROM configuration_scopes"))[0].count,"0");
   assert.equal((await db.query("SELECT count(*)::text AS count FROM configuration_heads"))[0].count,"0");

   const disabled=await good(await rev("orders-ui",flagBody(0,"first",false,100)));
   assert.equal(disabled.version,1);assert.equal(disabled.enabled,false);
   assert.deepEqual(await good(await rev("orders-ui",flagBody(0,"first",false,100))),disabled);
   assert.equal((await rev("orders-ui",flagBody(0,"first",true,100))).status,409);
   assert.equal((await rev("orders-ui",flagBody(0,"first",false,100),"erp","sandbox","tenant-a2")).status,409);
   assert.equal((await good(await evaluate("orders-ui"))).reason,"disabled");
   const race=await Promise.all([rev("orders-ui",flagBody(1,"race-a")),rev("orders-ui",flagBody(1,"race-b"))]);
   assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);
   const actualUser=tokens.user.subject;
   const constrained=await good(await rev("orders-ui",flagBody(2,"constrained",true,100,{
    allowlist:["person-a","person-b",actualUser],denylist:["person-b"],channels:["web"],minClientVersion:"2.1.0",
   })));
   assert.equal(constrained.version,3);
   const allowed={subjectRef:"person-a",channel:"web",clientVersion:"2.1.0"};
   assert.equal((await good(await evaluate("orders-ui","sandbox",allowed))).enabled,true);
   assert.equal((await good(await evaluate("orders-ui","sandbox",{...allowed,subjectRef:"person-b"}))).reason,"excluded");
   assert.equal((await good(await evaluate("orders-ui","sandbox",{...allowed,subjectRef:"other"}))).reason,"not_allowlisted");
   assert.equal((await good(await evaluate("orders-ui","sandbox",{...allowed,clientVersion:"2.0.5"}))).reason,"constraint_mismatch");
   assert.equal((await good(await evaluate("orders-ui","sandbox",{subjectRef:"person-a"}))).enabled,false);
   assert.equal((await evaluate("orders-ui","sandbox",{})).status,400);
   assert.equal((await good(await evaluate("orders-ui","user",{channel:"web",clientVersion:"2.1.0"}))).enabled,true);
   assert.equal((await evaluate("orders-ui","user",allowed)).status,400);
   assert.equal((await good(await preview("orders-ui",allowed))).enabled,true);
   assert.equal((await post(flags("orders-ui")+"/preview",allowed,"sandbox")).status,403);
   const small=await good(await rev("cohort-ui",flagBody(0,"small",true,30)));
   for(const subject of ["fixture-1","fixture-2","fixture-3"]){
    const result=await good(await evaluate("cohort-ui","sandbox",{subjectRef:subject}));
    assert.equal(result.bucket,cohort(scopes[1],"cohort-ui",subject));
    assert.equal(result.enabled,result.bucket<3000);
   }
   await good(await rev("cohort-ui",flagBody(small.version,"large",true,60)));
   const rolled=await good(await rollback("cohort-ui","flags",{expectedVersion:2,targetVersion:1,idempotencyKey:"rollback",reason:"release_rollback"}));
   assert.equal(rolled.version,3);assert.equal(rolled.sourceVersion,1);assert.equal(rolled.rolloutPercent,30);
   assert.deepEqual(await good(await rollback("cohort-ui","flags",{expectedVersion:2,targetVersion:1,idempotencyKey:"rollback",reason:"release_rollback"})),rolled);
   assert.equal((await rollback("cohort-ui","flags",{expectedVersion:3,targetVersion:3,idempotencyKey:"no",reason:"operator_reviewed"})).status,409);
   assert.equal((await rollback("cohort-ui","flags",{expectedVersion:3,targetVersion:1,idempotencyKey:"no",reason:"operator_reviewed"},"erp","sandbox","sandbox")).status,403);
   const history=await good(await get(flags("cohort-ui")+"/history?limit=1"),200);assert.equal(history.nextCursor,1);
   assert.equal((await good(await get(flags("cohort-ui")+"/history?after=1"),200)).items.length,2);
   const listed=await good(await get(ref()+"/flags?limit=1"),200);assert.equal(listed.items.length,1);assert.ok(listed.nextCursor);
   assert.equal((await good(await get(ref()+"/flags?after="+listed.nextCursor),200)).items.length,1);

   // Exact environment, tenant and product isolation; never fall back.
   await good(await rev("orders-ui",flagBody(0,"dev",false,100),"erp","dev"));
   await good(await rev("orders-ui",flagBody(0,"production",true,100),"erp","production"));
   await good(await rev("orders-ui",flagBody(0,"foreign",false,100),"erp","sandbox","tenant-b"));
   assert.equal((await good(await evaluate("orders-ui","dev",allowed,"erp","dev"))).enabled,false);
   assert.equal((await good(await evaluate("orders-ui","production",allowed,"erp","production"))).enabled,true);
   assert.equal((await good(await evaluate("orders-ui","foreign",allowed))).enabled,false);
   assert.equal((await good(await evaluate("orders-ui","warehouse",allowed,"warehouse","sandbox"))).reason,"missing");
   assert.equal((await good(await get(ref()+"/flags","tenant-b"),200)).items.length,1);
   assert.equal((await get(ref("warehouse")+"/flags","tenant-b")).status,404);
   assert.equal((await get(flags("cohort-ui")+"/history","tenant-b")).status,404);

   const first=await good(await setting("checkout.enabled",setBody(0,"set-bool","boolean",true)));
   assert.deepEqual(await good(await setting("checkout.enabled",setBody(0,"set-bool","boolean",true))),first);
   assert.equal((await good(await value("checkout.enabled"),200)).value,true);
   assert.equal((await setting("checkout.enabled",setBody(1,"type-change","integer",1))).status,409);
   assert.equal((await setting("bad-bool",setBody(0,"bad","boolean","true"))).status,400);
   assert.equal((await setting("bad-int",setBody(0,"bad","integer",1.3))).status,400);
   assert.equal((await setting("bad-int",setBody(0,"bad","integer",2147483648))).status,400);
   for(const key of ["api-key","connection-string","smtp.password","oauth.token"])
     assert.equal((await setting(key,setBody(0,"bad","string","not-a-secret"))).status,400);
   assert.equal((await setting("banner",setBody(0,"bad","string","Bearer hidden-value"))).status,400);
   assert.equal((await setting("banner",setBody(0,"bad","string","https://example.com?token=hidden"))).status,400);
   await good(await setting("shipping.limit",setBody(0,"int","integer",100)));
   assert.equal((await good(await value("shipping.limit"),200)).value,100);
   await good(await setting("message.labels",setBody(0,"list","string_list",["فارسی","English"])));
   assert.deepEqual((await good(await value("message.labels"),200)).value,["فارسی","English"]);
   await good(await setting("endpoint",setBody(0,"url","string","https://example.com/catalog")));
   assert.equal((await good(await value("endpoint"),200)).type,"string");
   await good(await setting("checkout.enabled",setBody(1,"disable","boolean",true,false)));
   const unavailable=await good(await value("checkout.enabled"),200);
   assert.equal(unavailable.found,false);assert.equal(Object.hasOwn(unavailable,"value"),false);
   const restore=await good(await rollback("checkout.enabled","settings",{expectedVersion:2,targetVersion:1,idempotencyKey:"restore",reason:"configuration_error"}));
   assert.equal(restore.action,"rollback");assert.equal(restore.settingValue,true);
   assert.equal((await good(await value("checkout.enabled"),200)).found,true);
   assert.equal((await good(await value("checkout.enabled","dev","erp","dev"),200)).found,false);
   assert.equal((await good(await value("checkout.enabled","foreign"),200)).found,false);
   assert.equal((await value("checkout.enabled","warehouse")).status,403);
   assert.equal((await value("checkout.enabled","tenant-a")).status,403);
   assert.equal((await get(settings("checkout.enabled")+"/history","sandbox")).status,403);
   // Use actual HTTP through the optional fully typed SDK with separate
   // administrator and product OAuth resource scopes.
   const sdk=(token)=>new ConfigurationClient(new CorePlatformClient({baseUrl:base+"/",resource:tokens[token].resource,token:async()=>token,allowLoopbackHttp:true}));
   const manager=sdk("tenant-a"),consumer=sdk("sandbox");
   const capability=(token)=>createCapabilityClient({configuration:{baseUrl:base+"/",resource:tokens[token].resource,token:async()=>token,allowLoopbackHttp:true}}).configuration;
   assert.equal((await capability("tenant-a").products()).items.length,4);
   assert.equal((await capability("tenant-b").products()).items.length,1);
   await assert.rejects(capability("sandbox").products(),e=>e.status===403);

   assert.equal((await manager.products()).items.length,4);
   const sdkFirst=await manager.setFlag("erp","sandbox","sdk-feature",flagBody(0,"sdk-create",true,100));
   assert.equal(sdkFirst.version,1);assert.equal(await consumer.isEnabled("erp","sandbox","sdk-feature",{subjectRef:"person-a"}),true);
   assert.equal((await manager.flagHistory("erp","sandbox","sdk-feature")).items.length,1);
   await manager.setSetting("erp","sandbox","sdk-page-size",setBody(0,"sdk-int","integer",25));
   assert.equal(await consumer.valueOrDefault("erp","sandbox","sdk-page-size","integer",20),25);
   assert.equal(await consumer.valueOrDefault("erp","sandbox","sdk-page-size","string","fallback"),"fallback");
   assert.equal(await consumer.valueOrDefault("erp","dev","sdk-page-size","integer",20),20);
   assert.equal(await consumer.isEnabled("erp","dev","sdk-feature",{subjectRef:"person-a"}),false);
   assert.equal(await capability("sandbox").isEnabled("erp","sandbox","sdk-feature",{subjectRef:"person-a"}),true);
   assert.equal(await capability("sandbox").isEnabled("erp","dev","sdk-feature",{subjectRef:"person-a"}),false);
   assert.equal(await capability("sandbox").valueOrDefault("erp","sandbox","sdk-page-size","integer",20),25);

   deny("sandbox","configuration.evaluate");assert.equal((await evaluate("orders-ui","sandbox",allowed)).status,403);
   assert.equal(await consumer.isEnabled("erp","sandbox","sdk-feature",{subjectRef:"person-a"}),false);
   deny("tenant-a2","configuration.rollback");assert.equal((await rollback("checkout.enabled","settings",{expectedVersion:3,targetVersion:2,idempotencyKey:"no",reason:"operator_reviewed"},"erp","sandbox","tenant-a2")).status,403);
   // A trusted operator configuration change cannot silently reassign an old scope's values.
   const changed=new ConfigurationService(new ConfigurationRepository(db),new ConfiguredProductRegistry([{...scopes[1],resource:"rebound-resource"}]));
   await assert.rejects(changed.value({organizationId:ORG_A,resource:"rebound-resource",clientId:"test",kind:"machine"},"erp","sandbox","checkout.enabled"),/binding differs/);
   setIdentityDown(true);assert.equal((await get(root+"/products")).status,503);
  },{resources,tokens});
 }finally{if(old===undefined)delete process.env.WCP_CONFIG_PRODUCTS;else process.env.WCP_CONFIG_PRODUCTS=old;}
});
