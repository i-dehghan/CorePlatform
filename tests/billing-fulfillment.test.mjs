import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { service } from "../dist/services/billing/src/index.js";
import { createFulfillmentDispatcher } from "../dist/services/billing/src/fulfillment-outbox.js";
import { parseBuyerRef } from "../dist/services/billing/src/domain/fulfillment.js";
import { withService, ORG_A, ORG_B } from "./harness.mjs";

const ROOT = "/api/v1/billing";
const BUYER = "b3f70001-1577-4a2d-b1ef-000000000001";
const reference = (product) => `buyer:${BUYER}:${product}`;
const DAY = 86400000;

test("product-scoped zero-price Billing fulfillment outbox, lease/replay, destination binding and isolation", async () => {
  const receive = new Map(), payloads = [];
  let loseAck = false, foreignContext = false, unavailable = false;
  const auth = createServer(async (req,res) => {
    const json = (status, data) => {
      res.writeHead(status,{"content-type":"application/json"});
      res.end(JSON.stringify(data));
    };
    let body = "";
    for await (const chunk of req) body+=chunk;
    if (req.url === "/oidc/token") {
      const expected = "Basic "+Buffer.from("billing-worker:"+"z".repeat(32)).toString("base64");
      if (req.headers.authorization!==expected) return json(401,{});
      const p=new URLSearchParams(body);
      if (p.get("grant_type")!=="client_credentials" || p.get("scope")!=="entitlement.fulfill" || p.get("resource")!=="urn:imbria:api:billing-fulfillment") return json(400,{});
      return json(200,{access_token:"worker-token",token_type:"Bearer"});
    }
    if(req.headers.authorization!=="Bearer worker-token") return json(401,{});
    if(req.url==="/api/v1/service/check") {
      const expected={resource:"billing-fulfillment",permission:"entitlement.fulfill"};
      if(JSON.stringify(JSON.parse(body))!==JSON.stringify(expected)) return json(403,{});
      return json(201,{allowed:true,organizationId:foreignContext?ORG_B:ORG_A,
        clientId:"billing-worker",audience:"urn:imbria:api:billing-fulfillment"});
    }
    if(req.url==="/api/v1/billing-fulfillment") {
      if(req.headers["x-imbria-resource"]!=="billing-fulfillment") return json(403,{});
      if(unavailable) return json(503,{});
      const data=JSON.parse(body);
      assert.deepEqual(Object.keys(data).sort(), ["amount","billingPlanId","currency","customerRef","endsAt","startsAt","subscriptionId"].sort());
      assert.equal(data.amount,"0");
      assert.ok(parseBuyerRef(data.customerRef));
      assert.equal(data.currency,"IRR");
      payloads.push(data);
      const old=receive.get(data.subscriptionId);
      if(old) assert.deepEqual(old.data,data);
      const receipt=old?.receipt??randomUUID();
      receive.set(data.subscriptionId,{data,receipt});
      if(loseAck) { loseAck=false; return req.socket.destroy(); }
      return json(201,{id:receipt});
    }
    return json(404,{});
  });
  await new Promise(resolve=>auth.listen(0,"127.0.0.1",resolve));
  const issuer=`http://127.0.0.1:${auth.address().port}/oidc`;
  const target={organizationId:ORG_A,resource:"billing-fulfillment",clientId:"billing-worker",clientSecret:"z".repeat(32)};
  try {
    await withService(service, async ({request,db,deny}) => {
      const makePlan=async (code,price="0",token="tenant-a")=>{
        const r=await request("POST",ROOT+"/plans",{token,body:{name:code,code,version:1,price,currency:"IRR",periodDays:30,quotas:{calls:"100"}}});
        assert.equal(r.status,201,await r.clone().text());
        return (await r.json()).id;
      };
      const free=await makePlan("free-plan"), paid=await makePlan("paid-plan","500"), foreign=await makePlan("foreign-plan","0","tenant-b");
      const startsAt=new Date(Date.now()-DAY).toISOString();
      const subscribe=(customerRef,planId,idempotencyKey,opts={})=>request("POST",ROOT+"/subscriptions",{
        token:opts.token,body:{customerRef,planId,idempotencyKey,startsAt:opts.startsAt??startsAt}
      });
      const read=async r=>{assert.equal(r.status,201,await r.clone().text());return await r.json()};
      const state=async subscriptionId=>{
        const r=await request("GET",ROOT+`/subscriptions/${subscriptionId}/fulfillment`);
        assert.equal(r.status,200,await r.clone().text());
        return await r.json();
      };
      assert.equal((await subscribe("buyer:not-a-uuid:test-app",free,"malformed")).status,400);
      assert.equal((await subscribe(`Buyer:${BUYER}:test-app`,free,"noncanonical")).status,400);
      assert.equal((await subscribe(reference("a"),free,"short-app")).status,400);
      assert.equal((await subscribe(reference("erp-core"),free,"cross-org-plan",{token:"tenant-b"})).status,404);
      // A test-only fault in the additive outbox insertion must roll back both snapshots.
      await db.query("ALTER TABLE billing_fulfillment_outbox ADD CONSTRAINT test_outbox_insert_failure CHECK(false) NOT VALID");
      assert.equal((await subscribe(reference("fault-app"),free,"fail-atom")).status,409);
      await db.query("ALTER TABLE billing_fulfillment_outbox DROP CONSTRAINT test_outbox_insert_failure");
      assert.equal((await db.query("SELECT count(*)::text AS count FROM billing_subscriptions WHERE idempotency_key='fail-atom'"))[0].count,"0");
      assert.equal((await db.query("SELECT count(*)::text AS count FROM billing_invoices"))[0].count,"0");
      // Same buyer, same dates, different independently scoped products are valid.
      const [erp,warehouse]=await Promise.all([
        subscribe(reference("erp-core"),free,"first-erp").then(read),
        subscribe(reference("warehouse"),free,"first-warehouse").then(read),
      ]);
      assert.equal(erp.invoice.paymentVerified,false);
      assert.equal(erp.invoice.amount,"0");
      const replay=await read(await subscribe(reference("erp-core"),free,"first-erp"));
      assert.equal(replay.subscription.id,erp.subscription.id);
      assert.equal(replay.invoice.id,erp.invoice.id);
      assert.equal((await subscribe(reference("erp-core"),free,"overlap")).status,409);
      const adjacent=await read(await subscribe(reference("erp-core"),free,"next-erp",{startsAt:erp.subscription.endsAt}));
      const payable=await read(await subscribe(reference("paid-app"),paid,"paid"));
      const ordinary=await read(await subscribe("legacy-opaque-ref",free,"legacy"));
      const alien=await read(await subscribe(reference("erp-core"),foreign,"alien",{token:"tenant-b"}));
      assert.equal((await db.query("SELECT count(*)::text AS count FROM billing_fulfillment_outbox"))[0].count,"4");
      assert.equal((await state(payable.subscription.id)).state,"payment_pending");
      assert.equal((await state(ordinary.subscription.id)).state,"not_requested");
      assert.equal((await state(adjacent.subscription.id)).state,"pending");
      assert.equal((await request("GET",ROOT+`/subscriptions/${alien.subscription.id}/fulfillment`)).status,404);
      deny("tenant-a2","billing.read");
      assert.equal((await request("GET",ROOT+`/subscriptions/${erp.subscription.id}/fulfillment`,{token:"tenant-a2"})).status,403);
      assert.equal((await request("POST",ROOT+`/invoices/${payable.invoice.id}/pay`,{body:{paid:true}})).status,404);

      const worker=createFulfillmentDispatcher(db,{issuer,tenants:[target]});
      assert.throws(()=>createFulfillmentDispatcher(db,{issuer:"http://example.invalid/oidc",tenants:[target]}));
      assert.throws(()=>createFulfillmentDispatcher(db,{issuer:issuer+"?redirect=x",tenants:[target]}));
      assert.throws(()=>createFulfillmentDispatcher(db,{issuer,tenants:[target,target]}));

      // Explicit row selection: hold all except a single event while simulating lost acknowledgment.
      const due=async (id)=> {
        await db.query("UPDATE billing_fulfillment_outbox SET available_at=now()+interval '1 hour' WHERE organization_id=$1 AND state='pending'",[ORG_A]);
        await db.query("UPDATE billing_fulfillment_outbox SET available_at=now()-interval '1 second' WHERE organization_id=$1 AND subscription_id=$2 AND state='pending'",[ORG_A,id]);
      };
      await due(erp.subscription.id);
      loseAck=true;
      assert.deepEqual((await Promise.all([worker.tick(),worker.tick()])).sort(),[0,1]);
      let info=await state(erp.subscription.id);
      assert.equal(info.state,"pending");
      assert.equal(info.lastError,"transport_error");
      assert.equal(payloads.length,1);
      assert.equal(receive.size,1);
      await due(erp.subscription.id);
      assert.equal(await worker.tick(),1);
      info=await state(erp.subscription.id);
      assert.equal(info.state,"delivered");
      assert.equal(info.entitlementId,receive.get(erp.subscription.id).receipt);
      assert.equal(info.attempts,2);
      assert.equal(payloads.length,2);
      assert.equal(receive.size,1);
      assert.equal(await worker.tick(),0);

      // Recover a stale claim after process crash using the persisted destination digest.
      const crashed=await read(await subscribe(reference("stale-lease-app"),free,"crash-claim"));
      const priorDigest=(await db.query("SELECT target_digest FROM billing_fulfillment_outbox WHERE subscription_id=$1",[erp.subscription.id]))[0].target_digest;
      await db.query("UPDATE billing_fulfillment_outbox SET state='leased',lease_id=$2,lease_until=now()-interval '1 second',attempts=1,target_digest=$3 WHERE subscription_id=$1",[crashed.subscription.id,randomUUID(),priorDigest]);
      assert.equal(await worker.tick(),1);
      const recovered=await state(crashed.subscription.id);
      assert.equal(recovered.state,"delivered");
      assert.equal(recovered.attempts,2);
      assert.equal(receive.size,2);

      // Temporary unavailable destination may retry, but routing may not change.
      await due(warehouse.subscription.id);
      unavailable=true;
      assert.equal(await worker.tick(),1);
      assert.equal((await state(warehouse.subscription.id)).lastError,"fulfillment_503");
      const changed=createFulfillmentDispatcher(db,{issuer,tenants:[{...target,resource:"another-resource"}]});
      await due(warehouse.subscription.id);
      assert.equal(await changed.tick(),1);
      assert.equal((await state(warehouse.subscription.id)).lastError,"target_changed");
      assert.equal((await state(warehouse.subscription.id)).state,"dead");
      unavailable=false;
      assert.equal(receive.size,2);
      await due(adjacent.subscription.id);
      foreignContext=true;
      assert.equal(await worker.tick(),1);
      assert.equal((await state(adjacent.subscription.id)).lastError,"tenant_denied");
      assert.equal((await state(adjacent.subscription.id)).state,"dead");
      foreignContext=false;
      assert.equal(receive.size,2);
      assert.equal(await worker.tick(),0);

      // Defense-in-depth: a locally inserted payable event is still never projected.
      await db.query("INSERT INTO billing_fulfillment_outbox(organization_id,subscription_id) VALUES($1,$2)",[ORG_A,payable.subscription.id]);
      assert.equal(await worker.tick(),1);
      assert.equal((await db.query("SELECT state,last_error FROM billing_fulfillment_outbox WHERE subscription_id=$1",[payable.subscription.id]))[0].last_error,"snapshot_ineligible");
      assert.equal(receive.size,2);
      assert.equal(await worker.tick(),0);
      assert.equal((await db.query("SELECT state FROM billing_fulfillment_outbox WHERE subscription_id=$1",[alien.subscription.id]))[0].state,"pending");
      assert.equal(payloads[0].customerRef,reference("erp-core"));
      assert.equal(payloads[0].startsAt,startsAt);
      assert.equal(payloads[0].endsAt,erp.subscription.endsAt);
      assert.equal(payloads[0].billingPlanId,free);
      // Pre-upgrade opaque references that used the newly reserved prefix are
      // still idempotently replayable and never create historical outbox rows.
      const legacyReference="buyer:old-opaque-reference", legacyId=randomUUID(), legacyInvoice=randomUUID();
      await db.query("INSERT INTO billing_accounts(organization_id,customer_ref) VALUES($1,$2)",[ORG_A,legacyReference]);
      await db.query(`INSERT INTO billing_subscriptions(id,organization_id,idempotency_key,customer_ref,plan_id,starts_at,ends_at,price,currency,quotas,creator)
        VALUES($1,$2,'older-opaque',$3,$4,$5,$6,0,'IRR','{"calls":"100"}','machine:machine-a')`,[legacyId,ORG_A,legacyReference,free,startsAt,new Date(Date.parse(startsAt)+30*DAY).toISOString()]);
      await db.query("INSERT INTO billing_invoices(id,organization_id,subscription_id,customer_ref,amount,currency) VALUES($1,$2,$3,$4,0,'IRR')",[legacyInvoice,ORG_A,legacyId,legacyReference]);
      const old=await read(await subscribe(legacyReference,free,"older-opaque"));
      assert.equal(old.subscription.id,legacyId);
      assert.equal(old.invoice.id,legacyInvoice);
      assert.equal((await state(legacyId)).state,"not_requested");
    });
  } finally {
    auth.closeAllConnections();
    await new Promise(resolve=>auth.close(resolve));
  }
});
