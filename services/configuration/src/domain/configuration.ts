import { createHash } from "node:crypto";
import { z } from "zod";
import type { Actor } from "../../../../packages/runtime/src/contracts.js";

export const productKey=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
export const environment=z.enum(["dev","sandbox","production"]);
export type Environment=z.infer<typeof environment>;
export const itemKey=z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/)
 .refine(v=>!v.includes("..")&&!["constructor","prototype","__proto__"].includes(v));
const subjectRef=z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/);
const refs=z.array(subjectRef).max(100).refine(a=>new Set(a).size===a.length);
const channel=z.enum(["web","mobile","service"]);
const version=z.string().regex(/^(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})\.(0|[1-9][0-9]{0,4})$/).refine(v=>v.split(".").every(n=>Number(n)<=65535));
const commonFields={
 idempotencyKey:z.string().regex(/^[A-Za-z0-9._:-]{1,128}$/),
 expectedVersion:z.number().int().min(0).max(1000),
};
export const flagFields=z.object({
 enabled:z.boolean(),rolloutPercent:z.number().int().min(0).max(100),
 allowlist:refs.default([]),denylist:refs.default([]),
 channels:z.array(channel).min(1).max(3).refine(v=>new Set(v).size===v.length).optional(),
 minClientVersion:version.optional(),
}).strict();
export type FlagDefinition=z.infer<typeof flagFields>;
export const flagRevision=flagFields.extend(commonFields).strict();

const sensitiveNames=new Set(["password","passwd","passphrase","token","credential","credentials","secret","apikey","privatekey","clientsecret","connectionstring","accesskey","bearer","jwt","certificate","signing","otp","pin","cookie","session","authorization","refresh"]);
export function nonSecretKey(key:string){
 const simplified=key.toLowerCase().replace(/[^a-z0-9]/g,"");
 return !key.toLowerCase().split(/[._-]/).some(s=>sensitiveNames.has(s)) &&
   ![...sensitiveNames].filter(s=>s.length>=5).some(s=>simplified.includes(s));
}
export function nonSecretText(value:string){
 if (/[\u0000-\u001f\u007f]/.test(value)||/-----BEGIN |(?:bearer|basic)\s+|(?:password|passphrase|secret|token|api[_-]?key|client[_-]?secret|private[_-]?key|credential|connection[_-]?string|authorization)\s*[:=]/i.test(value))return false;
 if(/^(?:sk-|gh[pousr]_|glpat-|AKIA|eyJ)[A-Za-z0-9._=-]+/i.test(value)||/^[A-Za-z0-9+/_=-]{32,}$/.test(value)||
 /[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/.test(value))return false;
 if(/^[a-z][a-z0-9+.-]*:\/\//i.test(value)){
  try{
   const u=new URL(value);
   if(!["https:","http:"].includes(u.protocol)||u.username||u.password||u.search||u.hash||
      u.pathname.split("/").some(part=>/^[A-Za-z0-9+/_=-]{32,}$/.test(part)))return false;
  }catch{return false;}
 }
 return true;
}
const text=z.string().max(256).refine(nonSecretText,"Use non-secret configuration text only");
const settingVariants=[
 z.object({type:z.literal("boolean"),value:z.boolean(),enabled:z.boolean()}).strict(),
 z.object({type:z.literal("integer"),value:z.number().int().min(-2147483648).max(2147483647),enabled:z.boolean()}).strict(),
 z.object({type:z.literal("string"),value:text,enabled:z.boolean()}).strict(),
 z.object({type:z.literal("string_list"),value:z.array(text).max(32).refine(v=>new Set(v).size===v.length),enabled:z.boolean()}).strict(),
] as const;
export const settingDefinition=z.discriminatedUnion("type",settingVariants);
export type SettingDefinition=z.infer<typeof settingDefinition>;
export const settingRevision=z.discriminatedUnion("type",[
 settingVariants[0].extend(commonFields).strict(),settingVariants[1].extend(commonFields).strict(),
 settingVariants[2].extend(commonFields).strict(),settingVariants[3].extend(commonFields).strict(),
]);
export const rollbackInput=z.object({...commonFields,targetVersion:z.number().int().min(1).max(1000),
 reason:z.enum(["configuration_error","release_rollback","operator_reviewed"])}).strict();
export type RollbackInput=z.infer<typeof rollbackInput>;
export const evaluateInput=z.object({subjectRef:subjectRef.optional(),channel:channel.optional(),clientVersion:version.optional()}).strict();
export type EvaluateInput=z.infer<typeof evaluateInput>;
export const previewInput=evaluateInput.extend({subjectRef}).strict();
export const page=z.object({limit:z.coerce.number().int().min(1).max(100).default(25),after:itemKey.optional()}).strict();
export const historyPage=z.object({limit:z.coerce.number().int().min(1).max(100).default(25),after:z.coerce.number().int().min(1).max(1000).optional()}).strict();
export type Kind="flag"|"setting";
export type Definition=FlagDefinition|SettingDefinition;
export type Scope={organizationId:string;product:string;environment:Environment;resource:string};
export type Revision={
 key:string;kind:Kind;version:number;definition:Definition;enabled:boolean;
 rolloutPercent?:number;settingType?:SettingDefinition["type"];settingValue?:SettingDefinition["value"];actor:string;
 action:"set"|"rollback";sourceVersion:number|null;reason:string|null;createdAt:Date|string;
};
export type Change={idempotencyKey:string;expectedVersion:number;definition:Definition};
const principalKey=(a:Actor)=>a.kind==="user"?"user:"+a.resource+":"+a.subject:"machine:"+a.resource+":"+a.clientId;
export const actorKey=principalKey;
function stable(value:unknown):string {
 if(value===null||typeof value!=="object")return JSON.stringify(value);
 if(Array.isArray(value))return "["+value.map(stable).join(",")+"]";
 return "{"+Object.entries(value).sort(([a],[b])=>a<b?-1:a>b?1:0).map(([k,v])=>JSON.stringify(k)+":"+stable(v)).join(",")+"}";
}
export function requestDigest(actor:Actor,input:Change|RollbackInput,action:"set"|"rollback"){
 return createHash("sha256").update(stable({actor:principalKey(actor),action,input})).digest("hex");
}
export function cohort(scope:Scope,key:string,subject:string){
 const hash=createHash("sha256").update(JSON.stringify([scope.organizationId,scope.product,scope.environment,key,subject])).digest();
 return Math.floor(hash.readUInt32BE(0)*10000/4294967296);
}
function atLeastVersion(actual:string,minimum:string){
 const a=actual.split(".").map(Number),b=minimum.split(".").map(Number);
 for(let i=0;i<3;i++){if(a[i]!==b[i])return a[i]>b[i];}
 return true;
}
export function subjectFor(actor:Actor,input:EvaluateInput){
 if(actor.kind==="user"){
  if(!actor.subject||!subjectRef.safeParse(actor.subject).success||
     (input.subjectRef!==undefined&&input.subjectRef!==actor.subject))return null;
  return actor.subject;
 }
 return input.subjectRef??null;
}
export function evaluateFlag(scope:Scope,key:string,revision:Revision|undefined,stableSubject:string,input:EvaluateInput){
 const base={product:scope.product,environment:scope.environment,key,version:revision?.version??null};
 if(!revision||revision.kind!=="flag")return{...base,enabled:false,reason:"missing"};
 const f=revision.definition as FlagDefinition;
 if(!f.enabled)return{...base,enabled:false,reason:"disabled"};
 if(f.denylist.includes(stableSubject))return{...base,enabled:false,reason:"excluded"};
 if(f.allowlist.length&&!f.allowlist.includes(stableSubject))return{...base,enabled:false,reason:"not_allowlisted"};
 if((f.channels?.length&&(!input.channel||!f.channels.includes(input.channel)))||
    (f.minClientVersion&&(!input.clientVersion||!atLeastVersion(input.clientVersion,f.minClientVersion))))
  return{...base,enabled:false,reason:"constraint_mismatch"};
 const bucket=cohort(scope,key,stableSubject),enabled=bucket<f.rolloutPercent*100;
 return{...base,enabled,reason:enabled?"enabled":"outside_cohort",bucket};
}
export function resolveSetting(scope:Scope,key:string,revision?:Revision){
 const base={product:scope.product,environment:scope.environment,key,version:revision?.version??null};
 if(!revision||revision.kind!=="setting")return{...base,found:false,reason:"missing"};
 const d=revision.definition as SettingDefinition;
 if(!d.enabled)return{...base,found:false,reason:"disabled"};
 return{...base,found:true,type:d.type,value:d.value};
}
export const MAX_ITEMS=200,MAX_REVISIONS=1000;
