import type { Actor } from "../../../../packages/runtime/src/contracts.js";
import type {
  PublishInput,ReplayInput,SubscriptionInput,eventView,subscriptionView,deliveryView,
} from "../domain/events.js";

export type PageRequest={limit:number;after?:string};
export type PageResult<T>={items:T[];nextCursor:string|null};
export type EventView=ReturnType<typeof eventView>;
export type SubscriptionView=ReturnType<typeof subscriptionView>;
export type DeliveryView=ReturnType<typeof deliveryView>;
export type InboxView=DeliveryView&{event:EventView};
export type AuditView={
 id:string;position:string;subscriptionId:string;deliveryId:string|null;action:string;actor:string;
 reason:string|null;replayGeneration:number|null;occurredAt:Date|string;
};

/** Application boundary: no SQL, Nest runtime, URL or signing material leaks in. */
export abstract class EventStore {
 abstract publish(actor:Actor,input:PublishInput):Promise<EventView&{deliveryCount:number}>;
 abstract createSubscription(actor:Actor,input:SubscriptionInput,targetDigest:string|null):Promise<SubscriptionView>;
 abstract disable(actor:Actor,id:string):Promise<SubscriptionView>;
 abstract events(actor:Actor,p:PageRequest):Promise<PageResult<EventView>>;
 abstract event(actor:Actor,id:string):Promise<EventView>;
 abstract subscriptions(actor:Actor,p:PageRequest):Promise<PageResult<SubscriptionView>>;
 abstract deliveries(actor:Actor,p:PageRequest&{subscriptionId?:string;state?:string}):Promise<PageResult<DeliveryView>>;
 abstract delivery(actor:Actor,id:string):Promise<DeliveryView>;
 abstract inbox(actor:Actor,id:string,p:PageRequest):Promise<PageResult<InboxView>>;
 abstract ack(actor:Actor,sub:string,id:string):Promise<{deliveryId:string;acknowledgedAt:Date|string}>;
 abstract replay(actor:Actor,id:string,input:ReplayInput):Promise<{auditId:string;deliveryId:string;replayGeneration:number|null}>;
 abstract auditHistory(actor:Actor,p:PageRequest&{subscriptionId?:string}):Promise<PageResult<AuditView>>;
}
export abstract class EndpointPolicy {
 abstract digestFor(org:string,key:string):string|undefined;
 abstract keysFor(org:string):{key:string}[];
}
