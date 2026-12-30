import { createHash } from "node:crypto";
import { z } from "zod";
import { productKey,type Scope } from "./configuration.js";

const slug=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
// Production-named configuration metadata is not approved for outbound delivery.
const routeSchema=z.object({
 organizationId:z.uuid().refine(v=>v===v.toLowerCase()),product:productKey,
 environment:z.enum(["dev","sandbox"]),sourceResource:slug,eventResource:slug,clientId:slug,endpoint:z.url(),
}).strict();
export type ChangeRoute=z.infer<typeof routeSchema>;
export const changeEventType="configuration.revision.changed";
export const maxChangeAttempts=8;

/** Trust roots are operator configuration only; never inferred from revision input. */
export function trustedUrl(input:string,path:string){
 const url=new URL(input);
 if(url.username||url.password||url.search||url.hash||url.pathname!==path||
    !(url.protocol==="https:"||(url.protocol==="http:"&&url.hostname==="127.0.0.1")))
  throw Error("Invalid configuration event trust root");
 return url;
}
export class ChangeRoutes {
 readonly issuer:string;
 readonly routes:ReadonlyArray<Readonly<ChangeRoute>>;
 constructor(issuer:string,value:unknown,production=false){
  const routes=z.array(routeSchema).max(300).parse(value);
  if(routes.length&&production)throw Error("Configuration event relay is nonproduction only");
  this.issuer=routes.length?trustedUrl(issuer,"/oidc").href:"";
  const seen=new Set<string>(),sources=new Set<string>(),targets=new Set<string>(),clients=new Set<string>();
  this.routes=Object.freeze(routes.map(r=>{
   const signature=JSON.stringify([r.organizationId,r.product,r.environment]);
   if(seen.has(signature)||sources.has(r.sourceResource)||targets.has(r.eventResource)||clients.has(r.clientId)
      ||r.sourceResource===r.eventResource||r.sourceResource===r.clientId||r.eventResource===r.clientId)
    throw Error("Duplicate or overlapping change-event route");
   seen.add(signature);sources.add(r.sourceResource);targets.add(r.eventResource);clients.add(r.clientId);
   return Object.freeze({...r,endpoint:trustedUrl(r.endpoint,"/").href});
  }));
  if([...sources].some(s=>targets.has(s)||clients.has(s))||[...targets].some(s=>clients.has(s)))
   throw Error("Overlapping change-event route identities");
 }
 find(scope:Scope){
  return this.routes.find(r=>r.organizationId===scope.organizationId&&r.product===scope.product&&r.environment===scope.environment&&r.sourceResource===scope.resource);
 }
 digest(route:Readonly<ChangeRoute>){
  // Worker-only secret can rotate without reassignment of an already committed event.
  return createHash("sha256").update(JSON.stringify([this.issuer,route.organizationId,route.product,route.environment,route.sourceResource,route.eventResource,route.clientId,route.endpoint])).digest("hex");
 }
}

export const changeEventData=z.object({
 product:productKey,environment:z.enum(["dev","sandbox"]),kind:z.enum(["setting","flag"]),action:z.enum(["set","rollback"]),
 version:z.number().int().min(1).max(1000),
}).strict();
const timestamp=z.iso.datetime();
export const changeEnvelope=z.object({eventId:z.uuid(),type:z.literal(changeEventType),occurredAt:timestamp,data:changeEventData}).strict();
export type ChangeEnvelope=z.infer<typeof changeEnvelope>;
