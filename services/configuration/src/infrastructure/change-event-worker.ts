import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { Database } from "../../../../packages/runtime/src/index.js";
import {
 ChangeRoutes,changeEnvelope,changeEventData,changeEventType,maxChangeAttempts,
 type ChangeRoute,type ChangeEnvelope,
} from "../domain/change-events.js";

const tokenSchema=z.object({
 access_token:z.string().regex(/^[A-Za-z0-9._~-]{1,2048}$/),
 token_type:z.string().refine(v=>v.toLowerCase()==="bearer"),
});
const contextSchema=z.object({organizationId:z.uuid(),clientId:z.string(),audience:z.string(),allowed:z.literal(true)});
const receiptSchema=z.object({
 eventId:z.uuid(),source:z.string(),type:z.literal(changeEventType),occurredAt:z.iso.datetime(),
 data:changeEventData,deliveryCount:z.number().int().min(0).max(50),
});
const secretsSchema=z.record(z.string(),z.string().regex(/^[A-Za-z0-9_-]{24,256}$/));
type Claim={event_id:string;source_resource:string;route_digest:string;attempts:number};

async function json(response:Response){
 const reader=response.body?.getReader();
 if(!reader)throw Error("invalid_response");
 const chunks:Uint8Array[]=[];let size=0;
 try{
  for(;;){
   const part=await reader.read();
   if(part.done)break;
   size+=part.value.length;
   if(size>16384)throw Error("invalid_response");
   chunks.push(part.value);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
 }finally{await reader.cancel().catch(()=>undefined);reader.releaseLock();}
}
async function request(url:URL,authorization:string,body:unknown,stage:string,extra:Record<string,string>={}){
 const form=body instanceof URLSearchParams;
 const response=await fetch(url,{
  method:"POST",redirect:"error",signal:AbortSignal.timeout(6000),
  headers:{authorization,"content-type":form?"application/x-www-form-urlencoded":"application/json",...extra},
  body:form?body:JSON.stringify(body),
 });
 if(!response.ok){await response.body?.cancel();throw Error(stage+"_"+response.status);}
 return json(response);
}

/** Retry a committed immutable event. No caller-supplied network destination,
 * no route reassignment and no configuration values are read or sent. */
export function createChangeEventWorker(db:Database,routes:ChangeRoutes,secretInput:unknown){
 if(process.env.NODE_ENV==="production")throw Error("Configuration event relay is nonproduction only");
 const secrets=secretsSchema.parse(secretInput);
 const expected=new Set(routes.routes.map(r=>r.clientId));
 if(!expected.size||Object.keys(secrets).length!==expected.size||new Set(Object.values(secrets)).size!==expected.size||[...expected].some(id=>!Object.hasOwn(secrets,id)))
  throw Error("Exact worker credential set required");
 const permission="events.publish";
 async function deliver(route:Readonly<ChangeRoute>,event:ChangeEnvelope){
  const issuer=routes.issuer;
  const target="urn:imbria:api:"+route.eventResource;
  const token=tokenSchema.safeParse(await request(new URL(issuer+"/token"),
   "Basic "+Buffer.from(route.clientId+":"+secrets[route.clientId]).toString("base64"),
   new URLSearchParams({grant_type:"client_credentials",resource:target,scope:permission}),"token"));
  if(!token.success)throw Error("token_invalid");
  const authorization="Bearer "+token.data.access_token;
  const context=contextSchema.safeParse(await request(new URL("/api/v1/service/check",issuer),authorization,
   {resource:route.eventResource,permission},"check"));
  if(!context.success||context.data.organizationId!==route.organizationId||context.data.clientId!==route.clientId||context.data.audience!==target)
   throw Error("tenant_denied");
  const receipt=receiptSchema.safeParse(await request(new URL("/api/v1/events/publish",route.endpoint),authorization,event,"publish",
   {"x-imbria-resource":route.eventResource}));
  if(!receipt.success||receipt.data.eventId!==event.eventId||receipt.data.source!==route.eventResource||
     receipt.data.occurredAt!==event.occurredAt||
     JSON.stringify(receipt.data.data)!==JSON.stringify(changeEventData.parse(event.data)))
   throw Error("invalid_receipt");
 }
 async function snapshot(route:Readonly<ChangeRoute>,row:Claim){
  const [revision]=await db.query<{kind:string;action:string;version:number;created_at:Date|string}>(`
   SELECT r.kind,r.action,r.version,r.created_at FROM configuration_change_outbox o
   JOIN configuration_scopes s ON s.organization_id=o.organization_id AND s.product=o.product
     AND s.environment=o.environment AND s.resource=o.source_resource
   JOIN configuration_revisions r ON r.organization_id=o.organization_id AND r.product=o.product
     AND r.environment=o.environment AND r.kind=o.kind AND r.key=o.key AND r.version=o.version
   WHERE o.organization_id=$1 AND o.product=$2 AND o.environment=$3 AND o.event_id=$4`,
   [route.organizationId,route.product,route.environment,row.event_id]);
  if(!revision)throw Error("snapshot_ineligible");
  const parsed=changeEnvelope.safeParse({
   eventId:row.event_id,type:changeEventType,occurredAt:new Date(revision.created_at).toISOString(),
   data:{product:route.product,environment:route.environment,kind:revision.kind,action:revision.action,version:revision.version},
  });
  if(!parsed.success)throw Error("snapshot_ineligible");
  return parsed.data;
 }
 async function tick(){
  let processed=0;
  for(const route of routes.routes){
   const scope=[route.organizationId,route.product,route.environment],lease=randomUUID();
   const row=await db.tx(async q=>{
    await q.query(`UPDATE configuration_change_outbox SET state='dead',last_error='attempt_limit',lease_id=NULL,lease_until=NULL
      WHERE organization_id=$1 AND product=$2 AND environment=$3 AND state IN ('pending','leased') AND attempts>=$4
      AND (lease_until IS NULL OR lease_until<=now())`,[...scope,maxChangeAttempts]);
    const [claimed]=await q.query<Claim>(`WITH next AS (
     SELECT event_id FROM configuration_change_outbox WHERE organization_id=$1 AND product=$2 AND environment=$3
     AND attempts<$5 AND ((state='pending' AND available_at<=now()) OR (state='leased' AND lease_until<=now()))
     ORDER BY created_at,event_id LIMIT 1 FOR UPDATE SKIP LOCKED)
     UPDATE configuration_change_outbox o SET state='leased',lease_id=$4,lease_until=now()+interval '30 seconds',attempts=o.attempts+1
     FROM next n WHERE o.event_id=n.event_id RETURNING o.event_id,o.source_resource,o.route_digest,o.attempts`,[...scope,lease,maxChangeAttempts]);
    return claimed;
   });
   if(!row)continue;
   processed++;
   let failure:string|undefined;
   try{
    if(row.source_resource!==route.sourceResource||row.route_digest!==routes.digest(route))throw Error("target_changed");
    await deliver(route,await snapshot(route,row));
   }catch(e){
    const code=e instanceof Error?e.message:"";
    failure=/^(target_changed|snapshot_ineligible|tenant_denied|token_invalid|invalid_response|invalid_receipt|(token|check|publish)_\d{3})$/.test(code)?code:"transport_error";
   }
   if(!failure){
    await db.query(`UPDATE configuration_change_outbox SET state='delivered',delivered_at=now(),last_error=NULL,lease_id=NULL,lease_until=NULL
     WHERE organization_id=$1 AND product=$2 AND environment=$3 AND event_id=$4 AND lease_id=$5`,[...scope,row.event_id,lease]);
   }else{
    const dead=row.attempts>=maxChangeAttempts||/^(target_changed|snapshot_ineligible|tenant_denied|token_invalid|(publish|check)_(400|403|404|409))$/.test(failure);
    await db.query(`UPDATE configuration_change_outbox SET state=$6,last_error=$7,lease_id=NULL,lease_until=NULL,
     available_at=now()+($8::integer*interval '1 second')
     WHERE organization_id=$1 AND product=$2 AND environment=$3 AND event_id=$4 AND lease_id=$5`,
     [...scope,row.event_id,lease,dead?"dead":"pending",failure,Math.min(300,2**row.attempts)]);
   }
  }
  return processed;
 }
 return {tick};
}
