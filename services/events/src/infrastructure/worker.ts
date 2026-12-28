import { randomUUID } from "node:crypto";
import { Database } from "../../../../packages/runtime/src/index.js";
import { canonicalJSON,MAX_ATTEMPTS,retryDelay } from "../domain/events.js";
import { WebhookRegistry,SigningRegistry } from "./webhook-config.js";
import { sendWebhook,type DeliveryResult } from "./webhook-transport.js";

type Claimed={
 id:string; organization_id:string; subscription_id:string; event_id:string; attempts:number;
};
type Snapshot={
 id:string; organization_id:string; subscription_id:string; event_id:string; endpoint_key:string; target_digest:string;
 enabled:boolean; type:string; source:string; subject_ref:string|null;occurred_at:Date|string;data:Record<string,unknown>;
};
export function createWebhookWorker(db:Database,endpoints:WebhookRegistry,keys:SigningRegistry){
 if(process.env.NODE_ENV==="production")throw Error("Webhook worker is not approved for production");
 if(!endpoints.entries.size)throw Error("Configure explicit webhook destinations");
 async function tick(){
  const lease=randomUUID();
  const claim=await db.tx(async(q)=>{
   await q.query(`UPDATE event_deliveries d SET state='dead',last_error=CASE WHEN NOT s.enabled THEN 'subscription_disabled' ELSE 'attempt_limit' END,lease_id=NULL,lease_until=NULL
    FROM event_subscriptions s WHERE s.organization_id=d.organization_id AND s.id=d.subscription_id AND d.mode='webhook'
    AND d.state IN ('pending','leased') AND (d.lease_until IS NULL OR d.lease_until<=now()) AND (NOT s.enabled OR d.attempts>=$1)`,[MAX_ATTEMPTS]);
   const [row]=await q.query<Claimed>(`
    WITH next AS (SELECT d.id,d.organization_id FROM event_deliveries d JOIN event_subscriptions s ON s.organization_id=d.organization_id AND s.id=d.subscription_id
     WHERE d.mode='webhook' AND s.enabled AND d.attempts<$2
     AND ((d.state='pending' AND d.available_at<=now()) OR (d.state='leased' AND d.lease_until<=now()))
     ORDER BY d.available_at,d.position LIMIT 1 FOR UPDATE OF d SKIP LOCKED)
    UPDATE event_deliveries d SET state='leased',attempts=d.attempts+1,total_attempts=d.total_attempts+1,lease_id=$1,lease_until=now()+interval '30 seconds'
    FROM next n WHERE d.organization_id=n.organization_id AND d.id=n.id
    RETURNING d.id,d.organization_id,d.subscription_id,d.event_id,d.attempts`,[lease,MAX_ATTEMPTS]);
   return row;
  });
  if(!claim)return 0;
  let result:DeliveryResult={ok:false,retry:false,code:"snapshot_missing"};
  try{
   const [row]=await db.query<Snapshot>(`
     SELECT d.id,d.organization_id,d.subscription_id,d.event_id,s.endpoint_key,s.target_digest,s.enabled,e.type,e.source,e.subject_ref,e.occurred_at,e.data
     FROM event_deliveries d JOIN event_subscriptions s ON s.organization_id=d.organization_id AND s.id=d.subscription_id
     JOIN event_records e ON e.organization_id=d.organization_id AND e.event_id=d.event_id
     WHERE d.organization_id=$1 AND d.id=$2 AND d.lease_id=$3 AND d.state='leased' AND d.lease_until>now()`,[claim.organization_id,claim.id,lease]);
   if(row&&!row.enabled)result={ok:false,retry:false,code:"subscription_disabled"};
   if(row?.enabled){
    const endpoint=endpoints.endpoint(row.organization_id,row.endpoint_key),key=keys.keyFor(row.organization_id,row.endpoint_key);
    if(!endpoint||!key)result={ok:false,retry:false,code:"endpoint_unavailable"};
    else if(endpoint.digest!==row.target_digest)result={ok:false,retry:false,code:"target_changed"};
    else{
     const body=canonicalJSON({specversion:"1.0",id:row.event_id,type:row.type,source:"urn:imbria:api:"+row.source,...(row.subject_ref?{subject:row.subject_ref}:{}),
       time:new Date(row.occurred_at).toISOString(),tenantid:row.organization_id,deliveryid:row.id,subscriptionid:row.subscription_id,data:row.data});
     result=await sendWebhook(endpoint,key,body,row.id);
    }
   }
  }catch{result={ok:false,retry:true,code:"dispatch_unavailable"};}
  if(result.ok)
   await db.query(`UPDATE event_deliveries SET state='delivered',delivered_at=now(),last_error=NULL,lease_id=NULL,lease_until=NULL
    WHERE organization_id=$1 AND id=$2 AND lease_id=$3`,[claim.organization_id,claim.id,lease]);
  else{
   await db.query(`UPDATE event_deliveries d SET state=CASE WHEN NOT s.enabled OR NOT $4::boolean OR attempts>=$5 THEN 'dead' ELSE 'pending' END,
    last_error=CASE WHEN NOT s.enabled THEN 'subscription_disabled' ELSE $6 END,lease_id=NULL,lease_until=NULL,
    available_at=now()+($7::integer*interval '1 second')
    FROM event_subscriptions s WHERE s.organization_id=d.organization_id AND s.id=d.subscription_id AND d.organization_id=$1 AND d.id=$2 AND d.lease_id=$3`,
    [claim.organization_id,claim.id,lease,result.retry,MAX_ATTEMPTS,result.code,retryDelay(claim.attempts)]);
  }
  return 1;
 }
 return {tick};
}
