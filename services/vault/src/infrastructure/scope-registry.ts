import {Injectable} from "@nestjs/common";
import {z} from "zod";
import {RuntimeIdentity} from "../../../../packages/runtime/src/index.js";
import {VaultScopeRegistry} from "../application/ports.js";
import {productKey,environment,resourceKey,type Scope,type Environment} from "../domain/vault.js";
const input=z.array(z.object({organizationId:z.uuid().refine(v=>v===v.toLowerCase()),product:productKey,environment,resource:resourceKey}).strict()).min(1).max(300);
export class ConfiguredVaultRegistry extends VaultScopeRegistry {
 private scopes=new Map<string,Scope>();
 constructor(value:unknown,identity:RuntimeIdentity){
  super();const resources=new Set<string>();
  for(const s of input.parse(value)){
   const key=this.key(s.organizationId,s.product,s.environment);
   if(!Object.hasOwn(identity.resources,s.resource)||identity.resources[s.resource]!==s.organizationId)throw Error("Vault scope must match runtime identity resource binding");
   if(this.scopes.has(key)||resources.has(s.resource))throw Error("Duplicate vault scope binding");
   this.scopes.set(key,Object.freeze({...s,issuer:identity.issuer}));resources.add(s.resource);
  }
 }
 private key(org:string,p:string,e:Environment){return JSON.stringify([org,p,e]);}
 find(org:string,p:string,e:Environment){return this.scopes.get(this.key(org,p,e));}
 list(org:string){return [...this.scopes.values()].filter(s=>s.organizationId===org);}
}
function configuration(){try{return JSON.parse(process.env.WCP_VAULT_SCOPES??"[]") as unknown;}catch{throw Error("Invalid vault scope registry");}}
@Injectable()
export class EnvironmentVaultRegistry extends ConfiguredVaultRegistry{
 constructor(identity:RuntimeIdentity){super(configuration(),identity);}
}
