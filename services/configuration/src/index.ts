import { Body,Controller,Get,Module,Param,Post,Query } from "@nestjs/common";
import { Principal,Permission,parse,type Actor } from "../../../packages/runtime/src/index.js";
import { ConfigurationService } from "./application/configuration-service.js";
import { ConfigurationStore,ProductScopeRegistry } from "./application/ports.js";
import { ConfigurationRepository } from "./infrastructure/configuration-repository.js";
import { EnvironmentProductRegistry } from "./infrastructure/product-registry.js";
import { EnvironmentChangeRoutes } from "./infrastructure/change-event-routes.js";
import { schema } from "./infrastructure/schema.js";
import { productKey,environment,itemKey,flagRevision,settingRevision,rollbackInput,evaluateInput,previewInput,page,historyPage } from "./domain/configuration.js";
@Controller("api/v1/configuration")
class ConfigurationController {
 constructor(private readonly service:ConfigurationService){}
 @Get("products") @Permission("configuration.read")
 products(@Principal() a:Actor){return this.service.products(a);}
 @Get("products/:product/environments/:environment/change-deliveries") @Permission("configuration.read")
 changeStatus(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string){
  return this.service.changeStatus(a,parse(productKey,p),parse(environment,e));
 }
 @Get("products/:product/environments/:environment/flags") @Permission("configuration.read")
 flags(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Query() q:unknown){
  return this.service.list(a,parse(productKey,p),parse(environment,e),"flag",parse(page,q));
 }
 @Get("products/:product/environments/:environment/flags/:key/history") @Permission("configuration.read")
 flagHistory(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Query() q:unknown){
  return this.service.history(a,parse(productKey,p),parse(environment,e),"flag",parse(itemKey,k),parse(historyPage,q));
 }
 @Post("products/:product/environments/:environment/flags/:key/revisions") @Permission("configuration.manage")
 flagSet(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  const{expectedVersion,idempotencyKey,...definition}=parse(flagRevision,b);
  return this.service.set(a,parse(productKey,p),parse(environment,e),"flag",parse(itemKey,k),{expectedVersion,idempotencyKey,definition});
 }
 @Post("products/:product/environments/:environment/flags/:key/rollback") @Permission("configuration.rollback")
 flagRollback(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  return this.service.rollback(a,parse(productKey,p),parse(environment,e),"flag",parse(itemKey,k),parse(rollbackInput,b));
 }
 @Post("products/:product/environments/:environment/flags/:key/evaluate") @Permission("configuration.evaluate")
 flagEvaluate(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  return this.service.evaluate(a,parse(productKey,p),parse(environment,e),parse(itemKey,k),parse(evaluateInput,b??{}));
 }
 @Post("products/:product/environments/:environment/flags/:key/preview") @Permission("configuration.read")
 flagPreview(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  return this.service.evaluate(a,parse(productKey,p),parse(environment,e),parse(itemKey,k),parse(previewInput,b),true);
 }
 @Get("products/:product/environments/:environment/settings") @Permission("configuration.read")
 settings(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Query() q:unknown){
  return this.service.list(a,parse(productKey,p),parse(environment,e),"setting",parse(page,q));
 }
 @Get("products/:product/environments/:environment/settings/:key/history") @Permission("configuration.read")
 settingHistory(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Query() q:unknown){
  return this.service.history(a,parse(productKey,p),parse(environment,e),"setting",parse(itemKey,k),parse(historyPage,q));
 }
 @Post("products/:product/environments/:environment/settings/:key/revisions") @Permission("configuration.manage")
 settingSet(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  const{expectedVersion,idempotencyKey,...definition}=parse(settingRevision,b);
  return this.service.set(a,parse(productKey,p),parse(environment,e),"setting",parse(itemKey,k),{expectedVersion,idempotencyKey,definition});
 }
 @Post("products/:product/environments/:environment/settings/:key/rollback") @Permission("configuration.rollback")
 settingRollback(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  return this.service.rollback(a,parse(productKey,p),parse(environment,e),"setting",parse(itemKey,k),parse(rollbackInput,b));
 }
 @Get("products/:product/environments/:environment/settings/:key/value") @Permission("configuration.consume")
 settingValue(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string){
  return this.service.value(a,parse(productKey,p),parse(environment,e),parse(itemKey,k));
 }
}
@Module({
 controllers:[ConfigurationController],
 providers:[ConfigurationService,EnvironmentChangeRoutes,{provide:ConfigurationStore,useClass:ConfigurationRepository},{provide:ProductScopeRegistry,useClass:EnvironmentProductRegistry}],
})
class ConfigurationModule{}
export const service={name:"configuration",module:ConfigurationModule,schema};
