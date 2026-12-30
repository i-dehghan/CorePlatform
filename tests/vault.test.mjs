import {test} from "node:test";
import assert from "node:assert/strict";
import {randomBytes,randomUUID} from "node:crypto";
import {service} from "../dist/services/vault/src/index.js";
import {createService,RuntimeIdentity} from "../dist/packages/runtime/src/index.js";
import {LocalKeyManager} from "../dist/services/vault/src/infrastructure/local-key-manager.js";
import {EnvelopeCipher} from "../dist/services/vault/src/infrastructure/envelope-cipher.js";
import {VaultRepository} from "../dist/services/vault/src/infrastructure/vault-repository.js";
import {ConfiguredVaultRegistry} from "../dist/services/vault/src/infrastructure/scope-registry.js";
import {VaultClient} from "../dist/packages/sdk/src/server.js";
import {withService,ORG_A,ORG_B} from "./harness.mjs";
const material=()=>randomBytes(32).toString("base64url");
const key="fixture.credential",sandbox={organizationId:ORG_A,product:"erp",environment:"sandbox",resource:"vault-erp-sandbox"};
const dev={...sandbox,environment:"dev",resource:"vault-erp-dev"},foreign={...sandbox,organizationId:ORG_B,resource:"vault-foreign"};
const path=(s=sandbox)=>"/api/v1/vault/products/"+s.product+"/environments/"+s.environment+"/secrets";
const changed=v=>(v[0]==="A"?"B":"A")+v.slice(1);
test("vault envelope authenticates issuer, tenant, product, environment, resource, name and version; wrap-only rotation",async()=>{
 const k1=material(),k2=material(),raw=randomBytes(48),ctx={...sandbox,issuer:"http://127.0.0.1:8080/oidc",key,version:1};
 const m1=new LocalKeyManager({active:"local-v1",keys:{"local-v1":k1}});
 const m2=new LocalKeyManager({active:"local-v2",keys:{"local-v1":k1,"local-v2":k2}});
 const m3=new LocalKeyManager({active:"local-v2",keys:{"local-v2":k2}});
 const a1=new EnvelopeCipher(m1),a2=new EnvelopeCipher(m2),a3=new EnvelopeCipher(m3);
 try{
  const a=await a1.encrypt(raw,ctx),b=await a1.encrypt(raw,ctx);
  assert.notDeepEqual(a,b);assert.ok((await a1.decrypt(a,ctx)).equals(raw));
  for(const scope of [{...ctx,issuer:"http://127.0.0.1:8081/oidc"},{...ctx,organizationId:ORG_B},{...ctx,product:"crm"},{...ctx,environment:"dev"},{...ctx,resource:"other-resource"},{...ctx,key:"other"},{...ctx,version:2}])await assert.rejects(()=>a1.decrypt(a,scope),/Vault cryptographic material unavailable or invalid/);
  for(const bad of [{...a,value:{...a.value,ciphertext:changed(a.value.ciphertext)}},{...a,value:{...a.value,nonce:changed(a.value.nonce)}},{...a,value:{...a.value,tag:changed(a.value.tag)}},{...a,key:{...a.key,ciphertext:changed(a.key.ciphertext)}},{...a,key:{...a.key,tag:changed(a.key.tag)}},{...a,key:{...a.key,keyId:"local-v2"}},{...a,key:b.key}]){
   await assert.rejects(()=>a2.decrypt(bad,ctx),/Vault cryptographic material unavailable or invalid/);
   await assert.rejects(()=>a2.rewrap(bad,ctx),/Vault cryptographic material unavailable or invalid/);
  }
  await assert.rejects(()=>a3.decrypt(a,ctx),/Vault cryptographic material unavailable or invalid/);
  const wrapped=await a2.rewrap(a,ctx),rotated={key:wrapped,value:a.value};
  assert.equal(wrapped.keyId,"local-v2");assert.ok((await a3.decrypt(rotated,ctx)).equals(raw));assert.deepEqual(rotated.value,a.value);
  await assert.rejects(()=>a1.decrypt(rotated,ctx),/Vault cryptographic material unavailable or invalid/);
  const wrong=new LocalKeyManager({active:"local-v1",keys:{"local-v1":material()}});
  try{await assert.rejects(()=>new EnvelopeCipher(wrong).decrypt(a,ctx),/Vault cryptographic material unavailable or invalid/);}finally{wrong.onModuleDestroy();}
  assert.throws(()=>new LocalKeyManager({active:"local-v1",keys:{"local-v1":k1}},true));
  assert.throws(()=>new LocalKeyManager({active:"local-v3",keys:{"local-v1":k1}}));
  assert.throws(()=>new LocalKeyManager({active:"local-v1",keys:{"local-v1":k1,"local-v2":k1}}));
  const identity=new RuntimeIdentity(ctx.issuer,{[sandbox.resource]:ORG_A});
  assert.throws(()=>new ConfiguredVaultRegistry([sandbox,{...dev,resource:sandbox.resource}],identity));
  assert.throws(()=>new ConfiguredVaultRegistry([{...sandbox,organizationId:ORG_B}],identity));
  await assert.rejects(()=>createService(service,{issuer:ctx.issuer,resources:{[sandbox.resource]:ORG_A},production:true}),/Nonproduction service/);
 }finally{raw.fill(0);m1.onModuleDestroy();m2.onModuleDestroy();m3.onModuleDestroy();}
});
test("vault HTTP: exact audiences, machine roles, atomic encrypted version and audit, replay, CAS, rotation and metadata isolation",async()=>{
 const k1=material(),k2=material(),all=["vault.metadata","vault.read","vault.write","vault.rotate"];
 const actor=(s,client,permissions,subject)=>({org:s.organizationId,resource:s.resource,client,permissions,...(subject?{subject}:{})});
 const tokens={"tenant-a":actor(sandbox,"writer",["vault.write"]),"tenant-a2":actor(sandbox,"writer-two",["vault.write"]),
 reader:actor(sandbox,"reader",["vault.read"]),rotate:actor(sandbox,"rotate",["vault.rotate"]),
 meta:actor(sandbox,"meta",["vault.metadata"],randomUUID()),unsafe:actor(sandbox,"unsafe",all,randomUUID()),
 dev:actor(dev,"dev",all),"tenant-b":actor(foreign,"foreign",all)};
 const resources=Object.fromEntries([sandbox,dev,foreign].map(s=>[s.resource,s.organizationId]));
 const old={};for(const [k,v] of Object.entries({WCP_VAULT_SCOPES:JSON.stringify([sandbox,dev,foreign]),WCP_VAULT_ACTIVE_KEY:"local-v1",WCP_VAULT_LOCAL_KEYS:JSON.stringify({"local-v1":k1})})){old[k]=process.env[k];process.env[k]=v;}
 try{await withService(service,async({request,base,db,deny})=>{
  const get=(url,token="meta",headers)=>request("GET",url,{token,headers});
  const post=(url,body,token="tenant-a",headers)=>request("POST",url,{body,token,headers});
  const ok=async(r,status=201)=>{assert.equal(r.status,status);return r.json();};
  const v1=material(),v2=material(),v3=material(),requests=new Map();
  const body=(expectedVersion,label,valueBase64=v1)=>{if(!requests.has(label))requests.set(label,randomUUID());return{expectedVersion,idempotencyKey:requests.get(label),valueBase64};};
  const target=path()+"/"+key,rev=target+"/revisions",values=target+"/value";
  assert.deepEqual((await ok(await get("/api/v1/vault/products"),200)).items,[{product:"erp",environment:"sandbox",resource:sandbox.resource}]);
  assert.equal((await get(path(dev),"meta")).status,403);
  assert.deepEqual((await ok(await get(path(),"tenant-b"),200)).items,[]);
  assert.equal((await get(path(),"tenant-b",{"x-imbria-resource":sandbox.resource})).status,403);
  assert.equal((await post(rev,{...body(0,"bad"),organizationId:ORG_B})).status,400);
  assert.equal((await post(rev,body(0,"encoding","A"))).status,400);
  for(const token of ["unsafe","meta","reader","dev"])assert.equal((await post(rev,body(0,"deny"),token)).status,403);
  await db.query("ALTER TABLE vault_audit ADD CONSTRAINT fixture_fail CHECK(false) NOT VALID");
  assert.equal((await post(rev,body(0,"fault"))).status,409);
  await db.query("ALTER TABLE vault_audit DROP CONSTRAINT fixture_fail");
  assert.equal((await db.query("SELECT count(*)::text AS n FROM vault_versions"))[0].n,"0");
  assert.equal((await db.query("SELECT count(*)::text AS n FROM vault_heads"))[0].n,"0");
  const first=await ok(await post(rev,body(0,"first")));
  assert.deepEqual(Object.keys(first).sort(),["createdAt","environment","key","keyId","product","rewrappedAt","version"]);
  assert.deepEqual(await ok(await post(rev,body(0,"first"))),first);
  assert.equal((await post(rev,body(0,"first",v2))).status,409);
  assert.equal((await post(rev,body(0,"first"),"tenant-a2")).status,409);
  const race=await Promise.all([post(rev,body(1,"race-a",v2)),post(rev,body(1,"race-b",v3))]);
  assert.deepEqual(race.map(r=>r.status).sort(),[201,409]);const expected=race[0].status===201?v2:v3;
  const [current]=await db.query("SELECT * FROM vault_versions WHERE version=2");
  const stored=JSON.stringify(await db.query("SELECT * FROM vault_versions"));
  for(const raw of [v1,v2,v3,k1,k2])assert.ok(!stored.includes(raw));
  for(const token of ["meta","unsafe","tenant-a","rotate","dev"])assert.equal((await get(values,token)).status,403);
  assert.equal((await get(values,"tenant-b")).status,404);
  assert.equal((await get(path(),"reader")).status,403);
  assert.ok((await ok(await get(values,"reader"),200)).valueBase64===expected);
  const history=await ok(await get(target+"/versions"),200),list=await ok(await get(path()),200);
  assert.equal(history.items.length,2);assert.equal(list.items[0].version,2);
  for(const forbidden of [v1,v2,v3,"ciphertext","wrapped_","nonce","actor_client_id","request_key"])assert.ok(!JSON.stringify({history,list}).includes(forbidden));
  assert.equal((await ok(await get(target+"/versions?limit=1"),200)).nextCursor,1);
  assert.equal((await get(values,"reader")).headers.get("cache-control"),"no-store");
  await db.query("ALTER TABLE vault_audit ADD CONSTRAINT fixture_read_fail CHECK(false) NOT VALID");
  const unlogged=await get(values,"reader");assert.equal(unlogged.status,409);assert.ok(!(await unlogged.text()).includes(expected));
  await db.query("ALTER TABLE vault_audit DROP CONSTRAINT fixture_read_fail");
  await ok(await post(path(foreign)+"/"+key+"/revisions",body(0,"first",v3),"tenant-b"));
  assert.ok((await ok(await get(path(foreign)+"/"+key+"/value","tenant-b"),200)).valueBase64===v3);
  assert.ok((await ok(await get(values,"reader"),200)).valueBase64===expected);
  await db.query("UPDATE vault_versions SET ciphertext=$1 WHERE organization_id=$2 AND version=2",[changed(current.ciphertext),ORG_A]);
  assert.equal((await get(values,"reader")).status,503);
  const rotPath=target+"/versions/2/rewrap";
  assert.equal((await post(rotPath,{expectedKeyId:"local-v1"},"rotate")).status,503);
  await db.query("UPDATE vault_versions SET ciphertext=$1 WHERE organization_id=$2 AND version=2",[current.ciphertext,ORG_A]);
  assert.equal((await post(rotPath,{expectedKeyId:"local-v1"},"unsafe")).status,403);
  assert.equal((await post(rotPath,{expectedKeyId:"local-v2"},"rotate")).status,409);
  const m2=new LocalKeyManager({active:"local-v2",keys:{"local-v1":k1,"local-v2":k2}}),repo=new VaultRepository(db,new EnvelopeCipher(m2));
  const [bound]=await db.query("SELECT issuer FROM vault_scopes WHERE organization_id=$1",[ORG_A]);
  const scope={...sandbox,issuer:bound.issuer},actor={organizationId:ORG_A,resource:scope.resource,clientId:"rotate",kind:"machine"};
  try{
   const r=await Promise.allSettled([repo.rewrap(actor,scope,key,2,{expectedKeyId:"local-v1"}),repo.rewrap(actor,scope,key,2,{expectedKeyId:"local-v1"})]);
   assert.deepEqual(r.map(x=>x.status).sort(),["fulfilled","rejected"]);
   const [after]=await db.query("SELECT ciphertext,key_id FROM vault_versions WHERE organization_id=$1 AND version=2",[ORG_A]);
   assert.equal(after.ciphertext,current.ciphertext);assert.equal(after.key_id,"local-v2");
   assert.equal((await get(values,"reader")).status,503);
   assert.ok((await repo.read({...actor,clientId:"reader"},scope,key)).valueBase64===expected);
   await assert.rejects(()=>repo.read(actor,{...scope,issuer:"http://127.0.0.1:9/oidc"},key),/Stored vault scope differs/);
   await assert.rejects(()=>repo.read({...actor,resource:"remapped"},{...scope,resource:"remapped"},key),/Stored vault scope differs/);
  }finally{m2.onModuleDestroy();}
  const sdk=new VaultClient({baseUrl:base+"/",resource:sandbox.resource,token:async()=>"meta",allowLoopbackHttp:true});
  assert.equal((await sdk.versions("erp","sandbox",key)).items[1].keyId,"local-v2");
  const audits=await db.query("SELECT action,previous_key_id FROM vault_audit WHERE organization_id=$1",[ORG_A]);
  assert.equal(audits.filter(x=>x.action==="write").length,2);assert.equal(audits.filter(x=>x.action==="rewrap").length,1);
  deny("meta","vault.metadata");assert.equal((await get(path())).status,403);
  globalThis.window={};try{assert.throws(()=>new VaultClient({baseUrl:base+"/",resource:sandbox.resource,token:async()=>"meta",allowLoopbackHttp:true}),/server-only/);}finally{delete globalThis.window;}
 },{resources,tokens});}finally{for(const [k,v] of Object.entries(old)){if(v===undefined)delete process.env[k];else process.env[k]=v;}}
});
