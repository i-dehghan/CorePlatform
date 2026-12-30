import { z } from "zod";
import type { CorePlatformClient } from "./index.js";

const env=z.enum(["dev","sandbox","production"]);
export type ConfigurationEnvironment=z.infer<typeof env>;
const product=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
const key=z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/).refine(v=>!v.includes(".."));
const subject=z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const channel=z.enum(["web","mobile","service"]);
const clientVersion=z.string().regex(/^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$/).refine(v=>v.split(".").every(n=>Number(n)<=65535));
const revisionNo=z.number().int().min(1).max(1000);
const selector=z.object({product,environment:env,key}).strict();
const flag=z.object({
 enabled:z.boolean(),rolloutPercent:z.number().int().min(0).max(100),
 allowlist:z.array(subject).max(100),denylist:z.array(subject).max(100),
 channels:z.array(channel).min(1).max(3).optional(),minClientVersion:clientVersion.optional(),
}).strict();
export type FlagDefinition=z.infer<typeof flag>;
export type FlagChange=Omit<FlagDefinition,"allowlist"|"denylist">&{allowlist?:string[];denylist?:string[];expectedVersion:number;idempotencyKey:string};
export type FlagContext={subjectRef?:string;channel?:z.infer<typeof channel>;clientVersion?:string};
const booleanDef=z.object({type:z.literal("boolean"),enabled:z.boolean(),value:z.boolean()}).strict();
const integerDef=z.object({type:z.literal("integer"),enabled:z.boolean(),value:z.number().int().min(-2147483648).max(2147483647)}).strict();
const stringDef=z.object({type:z.literal("string"),enabled:z.boolean(),value:z.string().max(256)}).strict();
const listDef=z.object({type:z.literal("string_list"),enabled:z.boolean(),value:z.array(z.string().max(256)).max(32)}).strict();
const setting=z.discriminatedUnion("type",[booleanDef,integerDef,stringDef,listDef]);
export type SettingDefinition=z.infer<typeof setting>;
export type SettingChange=SettingDefinition&{expectedVersion:number;idempotencyKey:string};
export type SettingTypes={boolean:boolean;integer:number;string:string;string_list:string[]};
const reasons=z.enum(["configuration_error","release_rollback","operator_reviewed"]);
export type ConfigurationRollback={expectedVersion:number;targetVersion:number;idempotencyKey:string;reason:z.infer<typeof reasons>};
const audit={key,version:revisionNo,actor:z.string(),action:z.enum(["set","rollback"]),sourceVersion:revisionNo.nullable(),reason:reasons.nullable(),createdAt:z.iso.datetime(),enabled:z.boolean()};
function correctHistory(v:{version:number;action:"set"|"rollback";sourceVersion:number|null;reason:string|null}){
 return v.action==="set"?v.sourceVersion===null&&v.reason===null:v.sourceVersion!==null&&v.sourceVersion<v.version&&v.reason!==null;
}
const flagRevision=z.object({...audit,kind:z.literal("flag"),definition:flag,rolloutPercent:z.number().int().min(0).max(100)}).strict()
 .refine(v=>correctHistory(v)&&v.enabled===v.definition.enabled&&v.rolloutPercent===v.definition.rolloutPercent);
const settingRevision=z.object({...audit,kind:z.literal("setting"),definition:setting,settingType:z.enum(["boolean","integer","string","string_list"]),settingValue:z.union([z.boolean(),z.number().int(),z.string(),z.array(z.string())])}).strict()
 .refine(v=>correctHistory(v)&&v.enabled===v.definition.enabled&&v.settingType===v.definition.type&&JSON.stringify(v.settingValue)===JSON.stringify(v.definition.value));
export type FlagRevision=z.infer<typeof flagRevision>;
export type SettingRevision=z.infer<typeof settingRevision>;
const resultBase=selector.extend({version:revisionNo.nullable()});
const flagResult=resultBase.extend({
 enabled:z.boolean(),reason:z.enum(["missing","disabled","excluded","not_allowlisted","constraint_mismatch","enabled","outside_cohort"]),
 bucket:z.number().int().min(0).max(9999).optional(),
}).strict().refine(v=>v.enabled===(v.reason==="enabled")&&(v.reason==="missing"?v.version===null:v.version!==null)&&
 ((v.reason==="enabled"||v.reason==="outside_cohort")===(v.bucket!==undefined)));
export type FlagEvaluation=z.infer<typeof flagResult>;
const valueResult=z.union([
 resultBase.extend({found:z.literal(false),reason:z.enum(["missing","disabled"])}).strict().refine(v=>v.reason==="missing"?v.version===null:v.version!==null),
 resultBase.extend({version:revisionNo,found:z.literal(true),type:z.literal("boolean"),value:z.boolean()}).strict(),
 resultBase.extend({version:revisionNo,found:z.literal(true),type:z.literal("integer"),value:z.number().int().min(-2147483648).max(2147483647)}).strict(),
 resultBase.extend({version:revisionNo,found:z.literal(true),type:z.literal("string"),value:z.string().max(256)}).strict(),
 resultBase.extend({version:revisionNo,found:z.literal(true),type:z.literal("string_list"),value:z.array(z.string().max(256)).max(32)}).strict(),
]);
export type SettingValue=z.infer<typeof valueResult>;
export type Page<T,C=string>={items:T[];nextCursor:C|null};
const changeStatus=z.object({product,environment:env,enabled:z.boolean(),counts:z.object({
 pending:z.number().int().nonnegative().max(1000000),leased:z.number().int().nonnegative().max(1000000),
 delivered:z.number().int().nonnegative().max(1000000),dead:z.number().int().nonnegative().max(1000000),
}).strict()}).strict();
export type ConfigurationChangeStatus=z.infer<typeof changeStatus>;
export type ProductEnvironment={product:string;environment:ConfigurationEnvironment;resource:string};
type ApiTransport=Pick<CorePlatformClient,"json">;
function pageSchema<T,C>(item:z.ZodType<T>,cursor:z.ZodType<C>){
 return z.object({items:z.array(item).max(100),nextCursor:cursor.nullable()}).strict();
}
function query(input?:{limit?:number;after?:string|number}){
 const params=new URLSearchParams();
 if(input?.limit!==undefined)params.set("limit",String(z.number().int().min(1).max(100).parse(input.limit)));
 if(input?.after!==undefined)params.set("after",String(input.after));
 return params.size?"?"+params.toString():"";
}
const scope=(p:string,e:ConfigurationEnvironment)=>"/api/v1/configuration/products/"+encodeURIComponent(product.parse(p))+"/environments/"+env.parse(e);
const item=(p:string,e:ConfigurationEnvironment,kind:"flags"|"settings",k:string)=>scope(p,e)+"/"+kind+"/"+encodeURIComponent(key.parse(k));
function checked<T extends {product:string;environment:ConfigurationEnvironment;key:string}>(result:T,p:string,e:ConfigurationEnvironment,k:string):T{
 if(result.product!==p||result.environment!==e||result.key!==k)throw Error("Configuration scope mismatch");
 return result;
}
function checkedRevision<T extends {key:string}>(result:T,k:string):T{
 if(result.key!==k)throw Error("Configuration key mismatch");
 return result;
}
/** Feature decisions are UI/rollout hints only. Never use as authorization.
 * Use a trusted registered OAuth audience via CorePlatformClient. */
export class ConfigurationClient {
 constructor(private readonly api:ApiTransport){}
 async products():Promise<{items:ProductEnvironment[]}>{
  return z.object({items:z.array(z.object({product,environment:env,resource:z.string().min(3).max(63)}).strict()).max(300)}).strict()
   .parse(await this.api.json("GET","/api/v1/configuration/products"));
 }
 async changeStatus(p:string,e:ConfigurationEnvironment):Promise<ConfigurationChangeStatus>{
  const result=changeStatus.parse(await this.api.json("GET",scope(p,e)+"/change-deliveries"));
  if(result.product!==p||result.environment!==e)throw Error("Configuration scope mismatch");
  return result;
 }
 async flags(p:string,e:ConfigurationEnvironment,input?:{limit?:number;after?:string}):Promise<Page<FlagRevision>>{
  return pageSchema(flagRevision,key).parse(await this.api.json("GET",scope(p,e)+"/flags"+query(input)));
 }
 async flagHistory(p:string,e:ConfigurationEnvironment,k:string,input?:{limit?:number;after?:number}):Promise<Page<FlagRevision,number>>{
  const result=pageSchema(flagRevision,revisionNo).parse(await this.api.json("GET",item(p,e,"flags",k)+"/history"+query(input)));
  result.items.forEach(r=>checkedRevision(r,k));return result;
 }
 async setFlag(p:string,e:ConfigurationEnvironment,k:string,input:FlagChange):Promise<FlagRevision>{
  return checkedRevision(flagRevision.parse(await this.api.json("POST",item(p,e,"flags",k)+"/revisions",input)),k);
 }
 async rollbackFlag(p:string,e:ConfigurationEnvironment,k:string,input:ConfigurationRollback):Promise<FlagRevision>{
  return checkedRevision(flagRevision.parse(await this.api.json("POST",item(p,e,"flags",k)+"/rollback",input)),k);
 }
 async evaluate(p:string,e:ConfigurationEnvironment,k:string,context:FlagContext={}):Promise<FlagEvaluation>{
  return checked(flagResult.parse(await this.api.json("POST",item(p,e,"flags",k)+"/evaluate",context)),p,e,k);
 }
 async preview(p:string,e:ConfigurationEnvironment,k:string,context:FlagContext&{subjectRef:string}):Promise<FlagEvaluation>{
  return checked(flagResult.parse(await this.api.json("POST",item(p,e,"flags",k)+"/preview",context)),p,e,k);
 }
 /** Only non-security features: missing, invalid response, auth/network errors all mean false. */
 async isEnabled(p:string,e:ConfigurationEnvironment,k:string,context:FlagContext={}):Promise<boolean>{
  try{return (await this.evaluate(p,e,k,context)).enabled;}catch{return false;}
 }
 async settings(p:string,e:ConfigurationEnvironment,input?:{limit?:number;after?:string}):Promise<Page<SettingRevision>>{
  return pageSchema(settingRevision,key).parse(await this.api.json("GET",scope(p,e)+"/settings"+query(input)));
 }
 async settingHistory(p:string,e:ConfigurationEnvironment,k:string,input?:{limit?:number;after?:number}):Promise<Page<SettingRevision,number>>{
  const result=pageSchema(settingRevision,revisionNo).parse(await this.api.json("GET",item(p,e,"settings",k)+"/history"+query(input)));
  result.items.forEach(r=>checkedRevision(r,k));return result;
 }
 async setSetting(p:string,e:ConfigurationEnvironment,k:string,input:SettingChange):Promise<SettingRevision>{
  return checkedRevision(settingRevision.parse(await this.api.json("POST",item(p,e,"settings",k)+"/revisions",input)),k);
 }
 async rollbackSetting(p:string,e:ConfigurationEnvironment,k:string,input:ConfigurationRollback):Promise<SettingRevision>{
  return checkedRevision(settingRevision.parse(await this.api.json("POST",item(p,e,"settings",k)+"/rollback",input)),k);
 }
 async value(p:string,e:ConfigurationEnvironment,k:string):Promise<SettingValue>{
  return checked(valueResult.parse(await this.api.json("GET",item(p,e,"settings",k)+"/value")),p,e,k);
 }
 /** Caller supplies a safe, typed default; never falls back to another environment. */
 async valueOrDefault<T extends keyof SettingTypes>(p:string,e:ConfigurationEnvironment,k:string,type:T,fallback:NoInfer<SettingTypes[T]>):Promise<SettingTypes[T]>{
  const valueTypes={boolean:booleanDef.shape.value,integer:integerDef.shape.value,string:stringDef.shape.value,string_list:listDef.shape.value};
  const safeDefault=valueTypes[type].parse(fallback) as SettingTypes[T];
  try {
   const result=await this.value(p,e,k);
   return result.found&&result.type===type?result.value as SettingTypes[T]:safeDefault;
  }catch{return safeDefault;}
 }
}
