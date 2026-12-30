import { BadRequestException,ForbiddenException,Injectable,NotFoundException } from "@nestjs/common";
import type { Actor } from "../../../../packages/runtime/src/contracts.js";
import { ConfigurationStore,ProductScopeRegistry,type ListPage,type HistoryPage } from "./ports.js";
import {
 evaluateFlag,resolveSetting,subjectFor,nonSecretKey,
 type Environment,type Kind,type Change,type RollbackInput,type EvaluateInput,type Scope,
} from "../domain/configuration.js";
@Injectable()
export class ConfigurationService {
 constructor(private readonly store:ConfigurationStore,private readonly registry:ProductScopeRegistry){}
 products(actor:Actor){return{items:this.registry.list(actor.organizationId).map(({organizationId,...s})=>s)};}
 private scope(actor:Actor,product:string,env:Environment,productOnly=false):Scope{
  const scope=this.registry.find(actor.organizationId,product,env);
  if(!scope){if(productOnly)throw new ForbiddenException("Resource is not configured for this product/environment");throw new NotFoundException("Product environment not configured");}
  if(productOnly&&actor.resource!==scope.resource)throw new ForbiddenException("Wrong product environment audience");
  return scope;
 }
 changeStatus(a:Actor,p:string,e:Environment){return this.store.changeStatus(this.scope(a,p,e));}
 list(a:Actor,p:string,e:Environment,k:Kind,page:ListPage){return this.store.list(this.scope(a,p,e),k,page);}
 history(a:Actor,p:string,e:Environment,k:Kind,key:string,page:HistoryPage){return this.store.history(this.scope(a,p,e),k,key,page);}
 set(a:Actor,p:string,e:Environment,k:Kind,key:string,input:Change){
  if(k==="setting"&&!nonSecretKey(key))throw new BadRequestException("Credential-like keys are not permitted in non-secret configuration");
  return this.store.set(a,this.scope(a,p,e),k,key,input);
 }
 rollback(a:Actor,p:string,e:Environment,k:Kind,key:string,input:RollbackInput){return this.store.rollback(a,this.scope(a,p,e),k,key,input);}
 async evaluate(a:Actor,p:string,e:Environment,key:string,input:EvaluateInput,preview=false){
  const scope=this.scope(a,p,e,!preview);
  const subject=preview?input.subjectRef:subjectFor(a,input);
  if(!subject)throw new BadRequestException("A verified user subject or stable machine subject reference is required");
  return evaluateFlag(scope,key,await this.store.current(scope,"flag",key),subject,input);
 }
 async value(a:Actor,p:string,e:Environment,key:string){
  const scope=this.scope(a,p,e,true);
  return resolveSetting(scope,key,await this.store.current(scope,"setting",key));
 }
}
