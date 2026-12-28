import { BadRequestException, Injectable } from "@nestjs/common";
import type { Actor } from "../../../../packages/runtime/src/contracts.js";
import type { PublishInput,ReplayInput,SubscriptionInput } from "../domain/events.js";
import { EventStore,EndpointPolicy } from "./ports.js";

@Injectable()
export class EventBus {
 constructor(private readonly repo:EventStore,private readonly registry:EndpointPolicy){}
 endpointAliases(actor:Actor){return{items:this.registry.keysFor(actor.organizationId)};}
 publish(actor:Actor,input:PublishInput){return this.repo.publish(actor,input);}
 createSubscription(actor:Actor,input:SubscriptionInput){
  const target=input.mode==="webhook"?this.registry.digestFor(actor.organizationId,input.endpointKey):undefined;
  if(input.mode==="webhook"&&!target)throw new BadRequestException("Unknown configured webhook endpoint");
  return this.repo.createSubscription(actor,input,target??null);
 }
 disable(actor:Actor,id:string){return this.repo.disable(actor,id);}
 events(actor:Actor,p:Parameters<EventStore["events"]>[1]){return this.repo.events(actor,p);}
 event(actor:Actor,id:string){return this.repo.event(actor,id);}
 subscriptions(actor:Actor,p:Parameters<EventStore["subscriptions"]>[1]){return this.repo.subscriptions(actor,p);}
 deliveries(actor:Actor,p:Parameters<EventStore["deliveries"]>[1]){return this.repo.deliveries(actor,p);}
 delivery(actor:Actor,id:string){return this.repo.delivery(actor,id);}
 inbox(actor:Actor,id:string,p:Parameters<EventStore["inbox"]>[2]){return this.repo.inbox(actor,id,p);}
 ack(actor:Actor,sub:string,id:string){return this.repo.ack(actor,sub,id);}
 replay(actor:Actor,id:string,input:ReplayInput){return this.repo.replay(actor,id,input);}
 audit(actor:Actor,p:Parameters<EventStore["auditHistory"]>[1]){return this.repo.auditHistory(actor,p);}
}
