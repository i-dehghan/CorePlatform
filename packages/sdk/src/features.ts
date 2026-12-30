import {ConfigurationClient,type ConfigurationEnvironment,type FlagContext,type FlagChange,type ConfigurationRollback,type SettingChange,type SettingTypes} from "./configuration.js";
/** Public REST DTOs only: no import from any service domain/database or secret provider. */
export type ServiceName="notification"|"gateway"|"files"|"audit"|"workflow"|"payment"|"billing"|"ticketing"|"events"|"configuration";
export type HttpMethod="GET"|"POST"|"PUT"|"PATCH"|"DELETE";
export interface FeatureTransport {json<T>(service:ServiceName, method:HttpMethod,path:string,body?:unknown,signal?:AbortSignal):Promise<T>}
export interface CursorPage<T>{items:T[];nextCursor:string|null}
export interface OffsetPage<T>{items:T[];nextOffset:number|null}
export interface OffsetQuery{offset?:number;limit?:number}
export interface CursorQuery{after?:string;limit?:number}
export type Channel="sms"|"email"|"push";
export type NotificationStatus="queued"|"sandbox_delivered"|"sandbox_failed";
export interface NotificationTemplate{code:string;version:number;channel:Channel;subject:string|null;body:string;created_at:string}
export interface NotificationMessage{id:string;template:string;version:number;channel:Channel;recipient:string;status:NotificationStatus;createdAt:string;availableAt:string;deliveredAt:string|null}
export interface TemplateInput{code:string;channel:Channel;subject?:string;body:string}
export interface QueueInput{template:string;version:number;recipient:string;variables:Record<string,string>;idempotencyKey:string;delaySeconds?:number}
export interface NotificationQuery{limit?:number;status?:NotificationStatus;before?:string;beforeId?:string}
export interface GatewayRoute{key:string;version:number;upstream:string;method:HttpMethod;enabled:boolean;requestsPerMinute:number;revision:number;createdAt:string;updatedAt:string}
export interface GatewayInput{key:string;version:number;upstream:string;method:HttpMethod;enabled?:boolean;requestsPerMinute?:number}
export interface FileMetadata{id:string;filename:string;contentType:string;size:number;sha256:string;createdAt:string}
export interface FileQuota{usedBytes:number;fileCount:number;maxBytes:number;maxFiles:number;maxFileBytes:number}
export interface FileUpload{filename:string;contentType:"application/octet-stream"|"application/pdf"|"image/png"|"image/jpeg"|"image/webp"|"text/plain";base64:string;idempotencyKey:string}
export type AuditCategory="authentication"|"administration"|"security"|"operation"|"business";
export type AuditSeverity="info"|"warn"|"error"|"critical";
export type AuditOutcome="success"|"failure"|"denied"|"unknown";
export interface AuditInput{eventId:string;source:string;action:string;category:AuditCategory;severity:AuditSeverity;outcome:AuditOutcome;occurredAt:string;correlationId?:string;requestId?:string;subject?:{type:string;id:string};reportedActorId?:string}
export interface AuditEvent extends Omit<AuditInput,"correlationId"|"requestId"|"subject"|"reportedActorId">{id:string;tenantId:string;submittedBy:{kind:"machine"|"user";id:string;clientId:string;resource:string};receivedAt:string;correlationId:string|null;requestId:string|null;subject:{type:string;id:string}|null;reportedActorId:string|null;attributes:Record<string,unknown>}
export interface AuditQuery{source?:string;action?:string;category?:AuditCategory;severity?:AuditSeverity;outcome?:AuditOutcome;correlationId?:string;requestId?:string;from?:string;to?:string;limit?:number;cursor?:string}
export type WorkflowKind="manual"|"approve"|"reject";
export interface WorkflowDefinitionInput{key:string;version:number;name:string;initial:string;states:{id:string;terminal:boolean;dueInMinutes?:number;transitions:{action:string;to:string;kind:WorkflowKind}[]}[]}
export interface WorkflowActor{kind:"user"|"machine";clientId:string;resource:string;subject?:string}
export interface WorkflowDefinition extends WorkflowDefinitionInput{createdBy:WorkflowActor;createdAt:string}
export interface WorkflowInstance{id:string;key:string;version:number;reference:string|null;state:string;status:"active"|"completed";revision:number;dueAt:string|null;createdBy:WorkflowActor;createdAt:string;updatedAt:string}
export interface WorkflowStart{key:string;version:number;reference?:string;idempotencyKey:string}
export interface WorkflowTransition{action:string;expectedRevision:number;idempotencyKey:string;note?:string}
export interface WorkflowHistory{revision:number;action:string;kind:WorkflowKind|"start";from:string|null;to:string;status:"active"|"completed";dueAt:string|null;actor:WorkflowActor;note:string|null;occurredAt:string}
export type Currency="IRR"|"USD"|"EUR";
export interface PaymentIntent{id:string;mode:"sandbox";provider:"sandbox";amount:string;currency:Currency;reference:string;status:"pending"|"succeeded"|"failed";createdAt:string;settlementId:string|null;settledAt:string|null}
export interface PaymentInput{idempotencyKey:string;amount:string;currency:Currency;reference:string}
export interface BillingPlanInput{code:string;version:number;name:string;price:string;currency:Currency;periodDays:number;quotas:Record<string,string>}
export interface BillingPlan extends BillingPlanInput{id:string;createdAt:string}
export interface BillingSubscription{id:string;customerRef:string;planId:string;startsAt:string;endsAt:string;price:string;currency:Currency;quotas:Record<string,string>;entitlement:"free"|"payment_pending";createdAt:string}
export interface BillingInvoice{id:string;subscriptionId:string;customerRef:string;amount:string;currency:Currency;status:"issued";paymentVerified:false;issuedAt:string}
export interface BillingSubscribe{idempotencyKey:string;customerRef:string;planId:string;startsAt:string}
export type TicketPriority="low"|"normal"|"high"|"urgent";
export type TicketStatus="open"|"in_progress"|"waiting_customer"|"resolved"|"closed";
export interface TicketInput{idempotencyKey:string;title:string;message:string;category?:string;priority?:TicketPriority}
export interface Ticket{id:string;cursor:string;title:string;category:string|null;priority:TicketPriority;status:TicketStatus;owner:{kind:"user"|"machine";id:string};assignee:{kind:"user"|"machine";id:string}|null;version:number;dueAt:string;createdAt:string;updatedAt:string}
export interface TicketQuery extends CursorQuery{status?:TicketStatus;priority?:TicketPriority}
export interface EventInput{eventId:string;type:string;subjectRef?:string;occurredAt:string;data:Record<string,unknown>}
export interface EventRecord{eventId:string;position:string;type:string;source:string;subjectRef:string|null;occurredAt:string;publishedAt:string}
export type SubscriptionInput={name:string;eventType:string;mode:"pull"}|{name:string;eventType:string;mode:"webhook";endpointKey:string};
export interface Subscription{id:string;position:string;name:string;eventType:string;mode:"pull"|"webhook";endpointKey:string|null;enabled:boolean;createdAt:string;disabledAt:string|null}
const segment=(value:string|number)=>{
 const x=String(value);if(!/^[A-Za-z0-9_-]{1,128}$/.test(x))throw new TypeError("Invalid route identifier");return x;
};
function query(input:object){const result=new URLSearchParams();for(const [k,v] of Object.entries(input))if(v!==undefined)result.set(k,String(v));const s=result.toString();return s?"?"+s:"";}
export function capabilityFeatures(transport:FeatureTransport){
 const req=<T>(service:ServiceName,method:HttpMethod,path:string,body?:unknown,signal?:AbortSignal)=>transport.json<T>(service,method,"/api/v1/"+service+path,body,signal);
 const get=<T>(service:ServiceName,path:string,signal?:AbortSignal)=>req<T>(service,"GET",path,undefined,signal);
 const configuration=(signal?:AbortSignal)=>new ConfigurationClient({
   json:(method,path,body)=>transport.json("configuration",method,path,body,signal)
 });
 return {
  notification:{
   templates:(signal?:AbortSignal)=>get<NotificationTemplate[]>("notification","/templates",signal),
   createTemplate:(input:TemplateInput,signal?:AbortSignal)=>req<NotificationTemplate>("notification","POST","/templates",input,signal),
   history:(input:NotificationQuery={},signal?:AbortSignal)=>get<NotificationMessage[]>("notification","/messages"+query(input),signal),
   queue:(input:QueueInput,signal?:AbortSignal)=>req<NotificationMessage>("notification","POST","/messages",input,signal),
  },
  gateway:{
   routes:(input:OffsetQuery={},signal?:AbortSignal)=>get<OffsetPage<GatewayRoute>>("gateway","/routes"+query(input),signal),
   route:(key:string,version:number,signal?:AbortSignal)=>get<GatewayRoute>("gateway","/routes/"+segment(key)+"/"+segment(version),signal),
   createRoute:(input:GatewayInput,signal?:AbortSignal)=>req<GatewayRoute>("gateway","POST","/routes",input,signal),
  },
  files:{
   list:(input:OffsetQuery={},signal?:AbortSignal)=>get<{items:FileMetadata[];limit:number;offset:number}>("files",query(input),signal),
   info:(id:string,signal?:AbortSignal)=>get<FileMetadata>("files","/"+segment(id),signal),
   quota:(signal?:AbortSignal)=>get<FileQuota>("files","/quota",signal),
   upload:(input:FileUpload,signal?:AbortSignal)=>req<FileMetadata>("files","POST","",input,signal),
   remove:(id:string,signal?:AbortSignal)=>req<void>("files","DELETE","/"+segment(id),undefined,signal),
  },
  audit:{
   list:(input:AuditQuery={},signal?:AbortSignal)=>get<CursorPage<AuditEvent>>("audit","/events"+query(input),signal),
   event:(id:string,signal?:AbortSignal)=>get<AuditEvent>("audit","/events/"+segment(id),signal),
   ingest:(input:AuditInput,signal?:AbortSignal)=>req<{event:AuditEvent;replayed:boolean}>("audit","POST","/events",input,signal),
  },
  workflow:{
   definitions:(input:{key?:string;afterKey?:string;afterVersion?:number;limit?:number}={},signal?:AbortSignal)=>get<{items:WorkflowDefinition[];next:{afterKey:string;afterVersion:number}|null}>("workflow","/definitions"+query(input),signal),
   define:(input:WorkflowDefinitionInput,signal?:AbortSignal)=>req<WorkflowDefinition>("workflow","POST","/definitions",input,signal),
   instances:(input:CursorQuery&{key?:string;status?:"active"|"completed"}={},signal?:AbortSignal)=>get<{items:WorkflowInstance[];next:{after:string}|null}>("workflow","/instances"+query(input),signal),
   instance:(id:string,signal?:AbortSignal)=>get<WorkflowInstance>("workflow","/instances/"+segment(id),signal),
   start:(input:WorkflowStart,signal?:AbortSignal)=>req<WorkflowInstance&{replay:boolean}>("workflow","POST","/instances",input,signal),
   transition:(id:string,kind:WorkflowKind,input:WorkflowTransition,signal?:AbortSignal)=>req<WorkflowHistory&{id:string;replay:boolean}>("workflow","POST","/instances/"+segment(id)+"/"+({manual:"transition",approve:"approve",reject:"reject"} as const)[kind],input,signal),
  },
  payment:{
   intents:(input:CursorQuery={},signal?:AbortSignal)=>get<CursorPage<PaymentIntent>>("payment","/intents"+query(input),signal),
   intent:(id:string,signal?:AbortSignal)=>get<PaymentIntent>("payment","/intents/"+segment(id),signal),
   createSandboxIntent:(input:PaymentInput,signal?:AbortSignal)=>req<PaymentIntent>("payment","POST","/intents",input,signal),
   settleSandbox:(id:string,input:{idempotencyKey:string;outcome:"succeeded"|"failed"},signal?:AbortSignal)=>req<PaymentIntent>("payment","POST","/intents/"+segment(id)+"/sandbox-settlement",input,signal),
  },
  billing:{
   plans:(input:CursorQuery={},signal?:AbortSignal)=>get<CursorPage<BillingPlan>>("billing","/plans"+query(input),signal),
   createPlan:(input:BillingPlanInput,signal?:AbortSignal)=>req<BillingPlan>("billing","POST","/plans",input,signal),
   subscriptions:(input:CursorQuery={},signal?:AbortSignal)=>get<CursorPage<BillingSubscription>>("billing","/subscriptions"+query(input),signal),
   subscribe:(input:BillingSubscribe,signal?:AbortSignal)=>req<{subscription:BillingSubscription;invoice:BillingInvoice}>("billing","POST","/subscriptions",input,signal),
   subscription:(id:string,signal?:AbortSignal)=>get<BillingSubscription>("billing","/subscriptions/"+segment(id),signal),
  },
  ticketing:{
   tickets:(input:TicketQuery={},signal?:AbortSignal)=>get<CursorPage<Ticket>>("ticketing","/tickets"+query(input),signal),
   createTicket:(input:TicketInput,signal?:AbortSignal)=>req<{ticket:Ticket;duplicate:boolean}>("ticketing","POST","/tickets",input,signal),
   ticket:(id:string,signal?:AbortSignal)=>get<Ticket>("ticketing","/tickets/"+segment(id),signal),
   supportQueue:(input:TicketQuery&{assignee?:"mine"|"unassigned";overdue?:"true"|"false"}={},signal?:AbortSignal)=>get<CursorPage<Ticket>>("ticketing","/support/tickets"+query(input),signal),
  },
  configuration:{
   products:(signal?:AbortSignal)=>configuration(signal).products(),
   changeStatus:(p:string,e:ConfigurationEnvironment,signal?:AbortSignal)=>configuration(signal).changeStatus(p,e),
   flags:(p:string,e:ConfigurationEnvironment,input?:{limit?:number;after?:string},signal?:AbortSignal)=>configuration(signal).flags(p,e,input),
   flagHistory:(p:string,e:ConfigurationEnvironment,k:string,input?:{limit?:number;after?:number},signal?:AbortSignal)=>configuration(signal).flagHistory(p,e,k,input),
   setFlag:(p:string,e:ConfigurationEnvironment,k:string,input:FlagChange,signal?:AbortSignal)=>configuration(signal).setFlag(p,e,k,input),
   rollbackFlag:(p:string,e:ConfigurationEnvironment,k:string,input:ConfigurationRollback,signal?:AbortSignal)=>configuration(signal).rollbackFlag(p,e,k,input),
   evaluate:(p:string,e:ConfigurationEnvironment,k:string,input:FlagContext={},signal?:AbortSignal)=>configuration(signal).evaluate(p,e,k,input),
   preview:(p:string,e:ConfigurationEnvironment,k:string,input:FlagContext&{subjectRef:string},signal?:AbortSignal)=>configuration(signal).preview(p,e,k,input),
   isEnabled:(p:string,e:ConfigurationEnvironment,k:string,input:FlagContext={},signal?:AbortSignal)=>configuration(signal).isEnabled(p,e,k,input),
   settings:(p:string,e:ConfigurationEnvironment,input?:{limit?:number;after?:string},signal?:AbortSignal)=>configuration(signal).settings(p,e,input),
   settingHistory:(p:string,e:ConfigurationEnvironment,k:string,input?:{limit?:number;after?:number},signal?:AbortSignal)=>configuration(signal).settingHistory(p,e,k,input),
   setSetting:(p:string,e:ConfigurationEnvironment,k:string,input:SettingChange,signal?:AbortSignal)=>configuration(signal).setSetting(p,e,k,input),
   rollbackSetting:(p:string,e:ConfigurationEnvironment,k:string,input:ConfigurationRollback,signal?:AbortSignal)=>configuration(signal).rollbackSetting(p,e,k,input),
   value:(p:string,e:ConfigurationEnvironment,k:string,signal?:AbortSignal)=>configuration(signal).value(p,e,k),
   valueOrDefault:<T extends keyof SettingTypes>(p:string,e:ConfigurationEnvironment,k:string,type:T,fallback:NoInfer<SettingTypes[T]>,signal?:AbortSignal)=>configuration(signal).valueOrDefault(p,e,k,type,fallback)
  },
  events:{
   records:(input:CursorQuery={},signal?:AbortSignal)=>get<CursorPage<EventRecord>>("events","/records"+query(input),signal),
   record:(id:string,signal?:AbortSignal)=>get<EventRecord&{data:Record<string,unknown>}>("events","/records/"+segment(id),signal),
   publish:(input:EventInput,signal?:AbortSignal)=>req<EventRecord&{data:Record<string,unknown>;deliveryCount:number}>("events","POST","/publish",input,signal),
   subscriptions:(input:CursorQuery={},signal?:AbortSignal)=>get<CursorPage<Subscription>>("events","/subscriptions"+query(input),signal),
   subscribe:(input:SubscriptionInput,signal?:AbortSignal)=>req<Subscription>("events","POST","/subscriptions",input,signal),
  }
 };
}
export type CapabilityClient=ReturnType<typeof capabilityFeatures>;
