import { Injectable } from "@nestjs/common";
import { ProductScopeRegistry } from "../application/ports.js";
import { ChangeRoutes } from "../domain/change-events.js";

@Injectable()
export class EnvironmentChangeRoutes extends ChangeRoutes {
 constructor(registry:ProductScopeRegistry){
  super(process.env.IMBRIA_ISSUER??"",JSON.parse(process.env.WCP_CONFIG_EVENT_ROUTES??"[]"),process.env.NODE_ENV==="production");
  for(const r of this.routes){
   if(registry.find(r.organizationId,r.product,r.environment)?.resource!==r.sourceResource||
     registry.list(r.organizationId).some(s=>s.resource===r.eventResource||s.resource===r.clientId))
    throw Error("Configuration event route has no exact product source binding");
  }
 }
}
