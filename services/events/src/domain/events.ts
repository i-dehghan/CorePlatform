import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import type { Actor } from "../../../../packages/runtime/src/contracts.js";

export const eventType = z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/);
export const endpointKey = z.string().regex(/^[a-z][a-z0-9._-]{0,62}$/);
const code = z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
export const id = z.uuid().transform(v=>v.toLowerCase());
export const cursor = z.string().regex(/^[1-9][0-9]{0,18}$/).refine(v => /^[1-9][0-9]{0,18}$/.test(v) && BigInt(v) <= 9223372036854775807n);
export const page = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(25),
  after: cursor.optional(),
}).strict();
export const state = z.enum(["pending","leased","delivered","dead"]);
export const deliveryPage = page.extend({
  subscriptionId: id.optional(), state: state.optional(),
}).strict();
export const auditPage = page.extend({subscriptionId:id.optional()}).strict();

function canonical(value: unknown, depth = 0, maxDepth = 12): string {
  if (depth > maxDepth) throw Error("Payload nesting too deep");
  if (typeof value === "number" && !Number.isFinite(value)) throw Error("Nonfinite number");
  if (value === null || typeof value === "boolean" || typeof value === "number" || typeof value === "string")
    return JSON.stringify(value);
  if (Array.isArray(value)) {
    if (value.length > 100) throw Error("Array too large");
    return "[" + value.map(v=>canonical(v, depth+1,maxDepth)).join(",") + "]";
  }
  if (!value || typeof value !== "object") throw Error("Invalid JSON");
  const entries = Object.entries(value);
  if (entries.length > 64 || entries.some(([k])=>k.length>80||["__proto__","prototype","constructor"].includes(k)))
    throw Error("Invalid object keys");
  return "{" + entries.sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([k,v])=>JSON.stringify(k)+":"+canonical(v,depth+1,maxDepth)).join(",") + "}";
}
export function canonicalJSON(value: unknown): string { return canonical(value); }
// Validate depth before recursive traversal beyond the budget. Avoid an
// unbounded recursive schema parse of a hostile deeply nested JSON input.
const payload = z.custom<Record<string,unknown>>(value=>{
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  try { return Buffer.byteLength(canonical(value,0,8))<=16384; } catch { return false; }
},"Payload must be bounded JSON object");
export const publishInput = z.object({
  eventId:id,type:eventType,subjectRef:code.optional(),
  occurredAt:z.iso.datetime().refine(value=>{
    const t=Date.parse(value);return Number.isFinite(t)&&t>=Date.UTC(2020,0,1)&&t<Date.UTC(2100,0,1);
  }),
  data:payload,
}).strict();
export type PublishInput = z.infer<typeof publishInput>;
export const subscriptionInput = z.discriminatedUnion("mode",[
  z.object({name:z.string().trim().min(1).max(120),eventType,mode:z.literal("pull")}).strict(),
  z.object({name:z.string().trim().min(1).max(120),eventType,mode:z.literal("webhook"),endpointKey}).strict(),
]);
export type SubscriptionInput = z.infer<typeof subscriptionInput>;
export const replayInput = z.object({
  idempotencyKey: code,
  reason: z.enum(["receiver_recovered","configuration_restored","operator_reviewed"]),
}).strict();
export type ReplayInput = z.infer<typeof replayInput>;

export const actorKey = (actor: Actor) => actor.kind==="user"
  ? "user:"+actor.resource+":"+actor.subject
  : "machine:"+actor.resource+":"+actor.clientId;
export function eventDigest(actor:Actor,input:PublishInput) {
  return createHash("sha256").update(canonicalJSON({
    actor:actorKey(actor),type:input.type,subjectRef:input.subjectRef??null,
    occurredAt:new Date(input.occurredAt).toISOString(),data:input.data,
  })).digest("hex");
}
export function signature(secretHex:string,timestamp:string,body:string) {
  return "v1="+createHmac("sha256",Buffer.from(secretHex,"hex"))
    .update(timestamp+"."+body).digest("hex");
}
/** Receiver helper: verify raw body freshness/signature before durable deduplication. */
export function verifySignature(secretHex:string,timestamp:string,body:string,actual:string,now=Date.now()) {
  if(!/^[a-f0-9]{64}$/.test(secretHex)||!/^\d{10}$/.test(timestamp)||!/^v1=[a-f0-9]{64}$/.test(actual)
    ||Math.abs(Math.floor(now/1000)-Number(timestamp))>300) return false;
  return timingSafeEqual(Buffer.from(signature(secretHex,timestamp,body)),Buffer.from(actual));
}
export const retryDelay = (attempt:number)=>Math.min(300,2**attempt);
export const MAX_ATTEMPTS=8, MAX_REPLAYS=3, MAX_ACTIVE_SUBSCRIPTIONS=50;

export type EventRecord = {
 event_id:string; position:string|bigint; type:string; source:string; subject_ref:string|null;
 occurred_at:Date|string; published_at:Date|string; data:Record<string,unknown>; digest:string;
};
export type SubscriptionRecord = {
 id:string; position:string|bigint; name:string; event_type:string; mode:"pull"|"webhook";
 endpoint_key:string|null; target_digest:string|null; enabled:boolean; created_at:Date|string; disabled_at:Date|string|null;
};
export type DeliveryRecord = {
 id:string; position:string|bigint; event_id:string; subscription_id:string; state:string;
 attempts:number; total_attempts:number; replay_count:number; available_at:Date|string;
 delivered_at:Date|string|null; last_error:string|null; created_at:Date|string;
};
export const eventView=(row:EventRecord,full=false)=>({
 eventId:row.event_id,position:String(row.position),type:row.type,source:row.source,subjectRef:row.subject_ref,
 occurredAt:row.occurred_at,publishedAt:row.published_at,...(full?{data:row.data}:{}),
});
export const subscriptionView=(row:SubscriptionRecord)=>({
 id:row.id,position:String(row.position),name:row.name,eventType:row.event_type,mode:row.mode,
 endpointKey:row.endpoint_key,enabled:row.enabled,createdAt:row.created_at,disabledAt:row.disabled_at,
});
export const deliveryView=(row:DeliveryRecord)=>({
 id:row.id,position:String(row.position),eventId:row.event_id,subscriptionId:row.subscription_id,state:row.state,
 attempts:row.attempts,totalAttempts:row.total_attempts,replayCount:row.replay_count,availableAt:row.available_at,
 deliveredAt:row.delivered_at,lastError:row.last_error,createdAt:row.created_at,
});
export function pageView<T extends {position:string|bigint}, U>(rows:T[],limit:number,view:(row:T)=>U) {
 return {items:rows.slice(0,limit).map(view),nextCursor:rows.length>limit?String(rows[limit-1].position):null};
}
