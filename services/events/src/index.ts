import { Body,Controller,Get,Module,Param,Post,Query } from "@nestjs/common";
import { z } from "zod";
import { Permission,Principal,parse,type Actor } from "../../../packages/runtime/src/index.js";
import { EventBus } from "./application/event-bus.js";
import { EventStore,EndpointPolicy } from "./application/ports.js";
import { ConfiguredEndpointPolicy } from "./infrastructure/webhook-config.js";
import { EventRepository } from "./infrastructure/event-repository.js";
import { schema } from "./infrastructure/schema.js";
import { page,deliveryPage,auditPage,id,publishInput,subscriptionInput,replayInput } from "./domain/events.js";
const empty=z.object({}).strict();
@Controller("api/v1/events")
class EventsController {
 constructor(private readonly bus:EventBus){}
 @Post("publish") @Permission("events.publish")
 publish(@Principal() a:Actor,@Body() b:unknown){return this.bus.publish(a,parse(publishInput,b));}
 @Get("records") @Permission("events.read")
 events(@Principal() a:Actor,@Query() q:unknown){return this.bus.events(a,parse(page,q));}
 @Get("records/:id") @Permission("events.read")
 event(@Principal() a:Actor,@Param("id") eventId:string){return this.bus.event(a,parse(id,eventId));}
 @Get("endpoints") @Permission("events.manage")
 endpoints(@Principal() a:Actor){return this.bus.endpointAliases(a);}
 @Post("subscriptions") @Permission("events.manage")
 createSubscription(@Principal() a:Actor,@Body() b:unknown){return this.bus.createSubscription(a,parse(subscriptionInput,b));}
 @Get("subscriptions") @Permission("events.read")
 subscriptions(@Principal() a:Actor,@Query() q:unknown){return this.bus.subscriptions(a,parse(page,q));}
 @Post("subscriptions/:id/disable") @Permission("events.manage")
 disable(@Principal() a:Actor,@Param("id") sub:string,@Body() b:unknown){parse(empty,b??{});return this.bus.disable(a,parse(id,sub));}
 @Get("subscriptions/:id/inbox") @Permission("events.consume")
 inbox(@Principal() a:Actor,@Param("id") sub:string,@Query() q:unknown){return this.bus.inbox(a,parse(id,sub),parse(page,q));}
 @Post("subscriptions/:id/inbox/:delivery/ack") @Permission("events.consume")
 ack(@Principal() a:Actor,@Param("id") sub:string,@Param("delivery") delivery:string,@Body() b:unknown){parse(empty,b??{});return this.bus.ack(a,parse(id,sub),parse(id,delivery));}
 @Get("deliveries") @Permission("events.read")
 deliveries(@Principal() a:Actor,@Query() q:unknown){return this.bus.deliveries(a,parse(deliveryPage,q));}
 @Get("deliveries/:id") @Permission("events.read")
 delivery(@Principal() a:Actor,@Param("id") d:string){return this.bus.delivery(a,parse(id,d));}
 @Post("deliveries/:id/replay") @Permission("events.replay")
 replay(@Principal() a:Actor,@Param("id") d:string,@Body() b:unknown){return this.bus.replay(a,parse(id,d),parse(replayInput,b));}
 @Get("audit") @Permission("events.read")
 audit(@Principal() a:Actor,@Query() q:unknown){return this.bus.audit(a,parse(auditPage,q));}
}
@Module({controllers:[EventsController],providers:[EventBus,{provide:EventStore,useClass:EventRepository},{provide:EndpointPolicy,useClass:ConfiguredEndpointPolicy}]})
class EventsModule{}
export const service={name:"events",module:EventsModule,schema};
