import {Body,Controller,Get,Module,Param,Post,Query} from "@nestjs/common";
import {z} from "zod";
import {Principal,Permission,parse,type Actor} from "../../../packages/runtime/src/index.js";
import {VaultService} from "./application/vault-service.js";
import {EnvelopeKeyManager,VaultScopeRegistry,VaultStore} from "./application/ports.js";
import {EnvelopeCipher} from "./infrastructure/envelope-cipher.js";
import {EnvironmentKeyManager} from "./infrastructure/local-key-manager.js";
import {EnvironmentVaultRegistry} from "./infrastructure/scope-registry.js";
import {VaultRepository} from "./infrastructure/vault-repository.js";
import {productKey,environment,secretKey,writeInput,rewrapInput,page,versionPage,MAX_VERSIONS} from "./domain/vault.js";
import {schema} from "./infrastructure/schema.js";
const versionParam=z.string().regex(/^[1-9][0-9]{0,3}$/).transform(Number).pipe(z.number().int().min(1).max(MAX_VERSIONS));
@Controller("api/v1/vault")
class VaultController{
 constructor(private readonly service:VaultService){}
 @Get("products") @Permission("vault.metadata")
 products(@Principal() a:Actor){return this.service.products(a);}
 @Get("products/:product/environments/:environment/secrets") @Permission("vault.metadata")
 list(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Query() q:unknown){
  return this.service.list(a,parse(productKey,p),parse(environment,e),parse(page,q));
 }
 @Get("products/:product/environments/:environment/secrets/:key/versions") @Permission("vault.metadata")
 versions(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Query() q:unknown){
  return this.service.versions(a,parse(productKey,p),parse(environment,e),parse(secretKey,k),parse(versionPage,q));
 }
 @Post("products/:product/environments/:environment/secrets/:key/revisions") @Permission("vault.write")
 write(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Body() b:unknown){
  return this.service.write(a,parse(productKey,p),parse(environment,e),parse(secretKey,k),parse(writeInput,b));
 }
 @Get("products/:product/environments/:environment/secrets/:key/value") @Permission("vault.read")
 read(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string){
  return this.service.read(a,parse(productKey,p),parse(environment,e),parse(secretKey,k));
 }
 @Post("products/:product/environments/:environment/secrets/:key/versions/:version/rewrap") @Permission("vault.rotate")
 rewrap(@Principal() a:Actor,@Param("product") p:string,@Param("environment") e:string,@Param("key") k:string,@Param("version") v:string,@Body() b:unknown){
  return this.service.rewrap(a,parse(productKey,p),parse(environment,e),parse(secretKey,k),parse(versionParam,v),parse(rewrapInput,b));
 }
}
@Module({controllers:[VaultController],providers:[VaultService,EnvelopeCipher,{provide:VaultScopeRegistry,useClass:EnvironmentVaultRegistry},{provide:EnvelopeKeyManager,useClass:EnvironmentKeyManager},{provide:VaultStore,useClass:VaultRepository}]})
class VaultModule{}
export const service={name:"vault",module:VaultModule,schema,nonproductionOnly:true as const};
