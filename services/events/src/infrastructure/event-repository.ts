import { Injectable, ConflictException, NotFoundException } from "@nestjs/common";
import { randomUUID } from "node:crypto";
import { Database, type Sql, type Actor } from "../../../../packages/runtime/src/index.js";
import {
 actorKey,canonicalJSON,eventDigest,eventView,subscriptionView,deliveryView,pageView,
 MAX_ACTIVE_SUBSCRIPTIONS,MAX_REPLAYS,
 type EventRecord,type SubscriptionRecord,type DeliveryRecord,type PublishInput,type SubscriptionInput,type ReplayInput,
} from "../domain/events.js";

import { EventStore,type PageRequest } from "../application/ports.js";
type Page=PageRequest;
type AuditRecord={
 id:string; position:string|bigint; subscription_id:string;delivery_id:string|null; actor:string;
 action:string;reason:string|null; replay_generation:number|null;occurred_at:Date|string;idempotency_key:string|null;
};
type Receipt={delivery_id:string;actor:string;acknowledged_at:Date|string};
@Injectable()
export class EventRepository extends EventStore {
 constructor(private readonly db:Database){super();}
 private async lockTenant(q:Sql,org:string){
  await q.query("INSERT INTO event_tenants(organization_id) VALUES($1) ON CONFLICT DO NOTHING",[org]);
  await q.query("SELECT organization_id FROM event_tenants WHERE organization_id=$1 FOR UPDATE",[org]);
 }
 private async subscription(q:Sql,org:string,id:string,lock=false){
  const [record]=await q.query<SubscriptionRecord>(
   "SELECT * FROM event_subscriptions WHERE organization_id=$1 AND id=$2"+(lock?" FOR SHARE":""),[org,id],
  );
  if(!record)throw new NotFoundException("Subscription not found");
  return record;
 }
 private async audit(q:Sql,actor:Actor,subId:string,action:string,extra?:{deliveryId:string;reason:string;key:string;generation:number}){
  const id=randomUUID();
  await q.query(`INSERT INTO event_admin_audit(id,organization_id,subscription_id,delivery_id,actor,action,reason,idempotency_key,replay_generation)
  VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[id,actor.organizationId,subId,extra?.deliveryId??null,actorKey(actor),action,extra?.reason??null,extra?.key??null,extra?.generation??null]);
  return id;
 }
 async publish(actor:Actor,input:PublishInput){
  const org=actor.organizationId,digest=eventDigest(actor,input);
  return this.db.tx(async(q)=>{
   await this.lockTenant(q,org);
   const [old]=await q.query<EventRecord>("SELECT * FROM event_records WHERE organization_id=$1 AND event_id=$2",[org,input.eventId]);
   if(old){
    if(old.digest!==digest)throw new ConflictException("Event id already used for a different payload or actor");
    const [count]=await q.query<{count:string}>("SELECT count(*)::text AS count FROM event_deliveries WHERE organization_id=$1 AND event_id=$2",[org,input.eventId]);
    return {...eventView(old,true),deliveryCount:Number(count.count)};
   }
   const [created]=await q.query<EventRecord>(`INSERT INTO event_records(organization_id,event_id,type,source,actor,subject_ref,occurred_at,data,digest)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8::jsonb,$9) RETURNING *`,[org,input.eventId,input.type,actor.resource,actorKey(actor),input.subjectRef??null,new Date(input.occurredAt).toISOString(),canonicalJSON(input.data),digest]);
   const subscriptions=await q.query<{id:string;mode:string}>(`SELECT id,mode FROM event_subscriptions
   WHERE organization_id=$1 AND event_type=$2 AND enabled ORDER BY position`,[org,input.type]);
   for(const sub of subscriptions)
    await q.query("INSERT INTO event_deliveries(id,organization_id,event_id,subscription_id,mode) VALUES($1,$2,$3,$4,$5)",[randomUUID(),org,created.event_id,sub.id,sub.mode]);
   return {...eventView(created,true),deliveryCount:subscriptions.length};
  });
 }
 async createSubscription(actor:Actor,input:SubscriptionInput,targetDigest:string|null){
  const org=actor.organizationId;
  return this.db.tx(async(q)=>{
   await this.lockTenant(q,org);
   const [count]=await q.query<{n:string}>("SELECT count(*)::text AS n FROM event_subscriptions WHERE organization_id=$1 AND enabled",[org]);
   if(Number(count.n)>=MAX_ACTIVE_SUBSCRIPTIONS)throw new ConflictException("Active subscription limit reached");
   const [created]=await q.query<SubscriptionRecord>(`INSERT INTO event_subscriptions(id,organization_id,name,event_type,mode,endpoint_key,target_digest)
   VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING *`,[randomUUID(),org,input.name,input.eventType,input.mode,input.mode==="webhook"?input.endpointKey:null,targetDigest]);
   await this.audit(q,actor,created.id,"subscription.created");
   return subscriptionView(created);
  });
 }
 async disable(actor:Actor,id:string){
  const org=actor.organizationId;
  return this.db.tx(async q=>{
   await this.lockTenant(q,org);
   const [record]=await q.query<SubscriptionRecord>("SELECT * FROM event_subscriptions WHERE organization_id=$1 AND id=$2 FOR UPDATE",[org,id]);
   if(!record)throw new NotFoundException("Subscription not found");
   if(!record.enabled)return subscriptionView(record);
   const [disabled]=await q.query<SubscriptionRecord>("UPDATE event_subscriptions SET enabled=false,disabled_at=now() WHERE organization_id=$1 AND id=$2 RETURNING *",[org,id]);
   // Do not falsely cancel an HTTP request that may already be on the wire.
   await q.query(`UPDATE event_deliveries SET state='dead',last_error='subscription_disabled',lease_id=NULL,lease_until=NULL
   WHERE organization_id=$1 AND subscription_id=$2 AND (state='pending' OR (state='leased' AND lease_until<=now()))`,[org,id]);
   await this.audit(q,actor,id,"subscription.disabled");
   return subscriptionView(disabled);
  });
 }
 async events(actor:Actor,p:Page){
  const rows=await this.db.query<EventRecord>("SELECT * FROM event_records WHERE organization_id=$1 AND ($2::bigint IS NULL OR position>$2::bigint) ORDER BY position LIMIT $3",[actor.organizationId,p.after??null,p.limit+1]);
  return pageView(rows,p.limit,row=>eventView(row));
 }
 async event(actor:Actor,id:string){
  const [row]=await this.db.query<EventRecord>("SELECT * FROM event_records WHERE organization_id=$1 AND event_id=$2",[actor.organizationId,id]);
  if(!row)throw new NotFoundException("Event not found");
  return eventView(row,true);
 }
 async subscriptions(actor:Actor,p:Page){
  const rows=await this.db.query<SubscriptionRecord>("SELECT * FROM event_subscriptions WHERE organization_id=$1 AND ($2::bigint IS NULL OR position>$2::bigint) ORDER BY position LIMIT $3",[actor.organizationId,p.after??null,p.limit+1]);
  return pageView(rows,p.limit,subscriptionView);
 }
 async deliveries(actor:Actor,p:Page&{subscriptionId?:string;state?:string}){
  if(p.subscriptionId)await this.subscription(this.db,actor.organizationId,p.subscriptionId);
  const rows=await this.db.query<DeliveryRecord>(`SELECT * FROM event_deliveries WHERE organization_id=$1
  AND ($2::bigint IS NULL OR position>$2::bigint) AND ($3::uuid IS NULL OR subscription_id=$3::uuid)
  AND ($4::text IS NULL OR state=$4) ORDER BY position LIMIT $5`,[actor.organizationId,p.after??null,p.subscriptionId??null,p.state??null,p.limit+1]);
  return pageView(rows,p.limit,deliveryView);
 }
 async delivery(actor:Actor,id:string){
  const [row]=await this.db.query<DeliveryRecord>("SELECT * FROM event_deliveries WHERE organization_id=$1 AND id=$2",[actor.organizationId,id]);
  if(!row)throw new NotFoundException("Delivery not found");
  return deliveryView(row);
 }
 async inbox(actor:Actor,subId:string,p:Page){
  return this.db.tx(async(q)=>{
   const sub=await this.subscription(q,actor.organizationId,subId,true);
   if(sub.mode!=="pull"||!sub.enabled)throw new ConflictException("Active pull subscription required");
   const rows=await q.query<DeliveryRecord&{event:EventRecord}>(`
     SELECT d.*,jsonb_build_object('event_id',e.event_id,'position',e.position::text,'type',e.type,'source',e.source,
       'subject_ref',e.subject_ref,'occurred_at',e.occurred_at,'published_at',e.published_at,'data',e.data) AS event
     FROM event_deliveries d JOIN event_records e ON e.organization_id=d.organization_id AND e.event_id=d.event_id
     WHERE d.organization_id=$1 AND d.subscription_id=$2 AND d.mode='pull' AND d.state='pending'
     AND ($3::bigint IS NULL OR d.position>$3::bigint) ORDER BY d.position LIMIT $4`,
    [actor.organizationId,subId,p.after??null,p.limit+1]);
   return pageView(rows,p.limit,row=>({...deliveryView(row),event:eventView(row.event,true)}));
  });
 }
 async ack(actor:Actor,subId:string,id:string){
  const org=actor.organizationId,key=actorKey(actor);
  return this.db.tx(async(q)=>{
   const sub=await this.subscription(q,org,subId,true);
   if(sub.mode!=="pull")throw new ConflictException("Pull subscription required");
   const [delivery]=await q.query<DeliveryRecord>("SELECT * FROM event_deliveries WHERE organization_id=$1 AND subscription_id=$2 AND id=$3 FOR UPDATE",[org,subId,id]);
   if(!delivery)throw new NotFoundException("Delivery not found");
   const [old]=await q.query<Receipt>("SELECT * FROM event_inbox_receipts WHERE organization_id=$1 AND delivery_id=$2",[org,id]);
   if(old){
    if(old.actor!==key)throw new ConflictException("Already acknowledged by another consumer");
    return {deliveryId:id,acknowledgedAt:old.acknowledged_at};
   }
   if(!sub.enabled||delivery.state!=="pending")throw new ConflictException("Pending active delivery required");
   const [receipt]=await q.query<Receipt>("INSERT INTO event_inbox_receipts(organization_id,delivery_id,actor) VALUES($1,$2,$3) RETURNING *",[org,id,key]);
   await q.query("UPDATE event_deliveries SET state='delivered',delivered_at=$3 WHERE organization_id=$1 AND id=$2",[org,id,receipt.acknowledged_at]);
   return {deliveryId:id,acknowledgedAt:receipt.acknowledged_at};
  });
 }
 async replay(actor:Actor,id:string,input:ReplayInput){
  const org=actor.organizationId;
  return this.db.tx(async q=>{
   await this.lockTenant(q,org);
   const [old]=await q.query<AuditRecord>("SELECT * FROM event_admin_audit WHERE organization_id=$1 AND idempotency_key=$2",[org,input.idempotencyKey]);
   if(old){
    if(old.action!=="delivery.replayed"||old.delivery_id!==id||old.actor!==actorKey(actor)||old.reason!==input.reason)
     throw new ConflictException("Replay key already used");
    return {auditId:old.id,deliveryId:id,replayGeneration:old.replay_generation};
   }
   const [initial]=await q.query<DeliveryRecord>("SELECT * FROM event_deliveries WHERE organization_id=$1 AND id=$2",[org,id]);
   if(!initial)throw new NotFoundException("Delivery not found");
   const sub=await this.subscription(q,org,initial.subscription_id,true);
   const [row]=await q.query<DeliveryRecord>("SELECT * FROM event_deliveries WHERE organization_id=$1 AND id=$2 FOR UPDATE",[org,id]);
   if(sub.mode!=="webhook"||!sub.enabled||row.state!=="dead"||row.replay_count>=MAX_REPLAYS)
    throw new ConflictException("Enabled dead webhook delivery below replay limit required");
   const generation=row.replay_count+1;
   await q.query(`UPDATE event_deliveries SET state='pending',attempts=0,replay_count=$3,last_error=NULL,available_at=now()
    WHERE organization_id=$1 AND id=$2`,[org,id,generation]);
   const auditId=await this.audit(q,actor,sub.id,"delivery.replayed",{deliveryId:id,reason:input.reason,key:input.idempotencyKey,generation});
   return {auditId,deliveryId:id,replayGeneration:generation};
  });
 }
 async auditHistory(actor:Actor,p:Page&{subscriptionId?:string}){
  if(p.subscriptionId)await this.subscription(this.db,actor.organizationId,p.subscriptionId);
  const rows=await this.db.query<AuditRecord>(`SELECT * FROM event_admin_audit WHERE organization_id=$1
  AND ($2::bigint IS NULL OR position>$2::bigint) AND ($3::uuid IS NULL OR subscription_id=$3::uuid) ORDER BY position LIMIT $4`,[actor.organizationId,p.after??null,p.subscriptionId??null,p.limit+1]);
  return pageView(rows,p.limit,row=>({id:row.id,position:String(row.position),subscriptionId:row.subscription_id,deliveryId:row.delivery_id,action:row.action,actor:row.actor,reason:row.reason,replayGeneration:row.replay_generation,occurredAt:row.occurred_at}));
 }
}
