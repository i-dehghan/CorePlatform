import { Injectable } from "@nestjs/common";
import { z } from "zod";
import { ProductScopeRegistry } from "../application/ports.js";
import { productKey,environment,type Scope,type Environment } from "../domain/configuration.js";

const input=z.array(z.object({
 organizationId:z.uuid().refine(v=>v===v.toLowerCase()),product:productKey,environment,
 resource:z.string().regex(/^[a-z][a-z0-9-]{2,62}$/),
}).strict()).max(300);
export class ConfiguredProductRegistry extends ProductScopeRegistry {
 private scopes:Map<string,Scope>;
 constructor(value:unknown){
  super();this.scopes=new Map();
  const resources=new Set<string>();
  for(const scope of input.parse(value)){
   const key=this.key(scope.organizationId,scope.product,scope.environment),resource=scope.resource;
   // Resource IDs are globally unique inside the Imbria issuer. Even a
   // same-tenant application may not impersonate a second environment.
   if(this.scopes.has(key)||resources.has(resource))throw Error("Duplicate product/environment resource binding");
   resources.add(resource);this.scopes.set(key,scope);
  }
 }
 private key(org:string,product:string,env:Environment){return JSON.stringify([org,product,env]);}
 find(org:string,product:string,env:Environment){return this.scopes.get(this.key(org,product,env));}
 list(org:string){return [...this.scopes.values()].filter(s=>s.organizationId===org).sort((a,b)=>a.product.localeCompare(b.product)||a.environment.localeCompare(b.environment));}
}
@Injectable()
export class EnvironmentProductRegistry extends ConfiguredProductRegistry {
 constructor(){super(JSON.parse(process.env.WCP_CONFIG_PRODUCTS??"[]"));}
}
