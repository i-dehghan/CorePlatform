import {ForbiddenException,Injectable} from "@nestjs/common";
import type {Actor} from "../../../../packages/runtime/src/contracts.js";
import {VaultScopeRegistry,VaultStore,type ListPage,type VersionPage} from "./ports.js";
import type {Environment,WriteInput,RewrapInput} from "../domain/vault.js";
@Injectable()
export class VaultService {
 constructor(private readonly registry:VaultScopeRegistry,private readonly store:VaultStore){}
 products(a:Actor){return{items:this.registry.list(a.organizationId).filter(s=>s.resource===a.resource).map(({organizationId,issuer,...s})=>s)};}
 private scope(a:Actor,p:string,e:Environment,machine=false){
  if(machine&&a.kind!=="machine")throw new ForbiddenException("Machine principal required");
  const s=this.registry.find(a.organizationId,p,e);
  if(!s||s.resource!==a.resource)throw new ForbiddenException("Wrong product environment audience");
  return s;
 }
 list(a:Actor,p:string,e:Environment,page:ListPage){return this.store.list(this.scope(a,p,e),page);}
 versions(a:Actor,p:string,e:Environment,key:string,page:VersionPage){return this.store.versions(this.scope(a,p,e),key,page);}
 write(a:Actor,p:string,e:Environment,key:string,input:WriteInput){return this.store.write(a,this.scope(a,p,e,true),key,input);}
 read(a:Actor,p:string,e:Environment,key:string){return this.store.read(a,this.scope(a,p,e,true),key);}
 rewrap(a:Actor,p:string,e:Environment,key:string,v:number,input:RewrapInput){return this.store.rewrap(a,this.scope(a,p,e,true),key,v,input);}
}
