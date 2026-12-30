import {createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import {Injectable} from "@nestjs/common";
import {z} from "zod";
import {EnvelopeKeyManager} from "../application/ports.js";
import {associatedData,keyId,type CipherPart,type SecretContext,type WrappedKey} from "../domain/vault.js";
const GCM="aes-256-gcm",canonical=/^[A-Za-z0-9_-]+$/;
function decode(value:string,length:number,exact=true){
 if(!canonical.test(value)||value.length>Math.ceil(length*4/3))throw Error("Invalid envelope");
 const bytes=Buffer.from(value,"base64url");
 if((exact?bytes.length!==length:bytes.length<1||bytes.length>length)||bytes.toString("base64url")!==value){
  bytes.fill(0);throw Error("Invalid envelope");
 }
 return bytes;
}
export function seal(key:Buffer,value:Buffer,aad:Buffer):CipherPart{
 const nonce=randomBytes(12),cipher=createCipheriv(GCM,key,nonce,{authTagLength:16});
 cipher.setAAD(aad);
 return{nonce:nonce.toString("base64url"),ciphertext:Buffer.concat([cipher.update(value),cipher.final()]).toString("base64url"),tag:cipher.getAuthTag().toString("base64url")};
}
export function open(key:Buffer,value:CipherPart,aad:Buffer,maximum:number,exact=false){
 const nonce=decode(value.nonce,12),tag=decode(value.tag,16),ciphertext=decode(value.ciphertext,maximum,exact);
 let part:Buffer|undefined,tail:Buffer|undefined;
 try{const cipher=createDecipheriv(GCM,key,nonce,{authTagLength:16});cipher.setAAD(aad);cipher.setAuthTag(tag);
  part=cipher.update(ciphertext);tail=cipher.final();return Buffer.concat([part,tail]);}
 finally{part?.fill(0);tail?.fill(0);}
}
const config=z.object({active:keyId,keys:z.record(keyId,z.string().length(43).regex(canonical))}).strict();
/** Explicit synthetic-only key manager. Never automatically replace missing keys. */
export class LocalKeyManager extends EnvelopeKeyManager{
 private readonly active:string;
 private readonly ring=new Map<string,Buffer>();
 constructor(settings:unknown,production=false){
  super();if(production||process.env.NODE_ENV==="production")throw Error("Local vault KMS is nonproduction only");
  try{
   const parsed=config.parse(settings),ids=Object.keys(parsed.keys);
   if(!ids.length||ids.length>16||!Object.hasOwn(parsed.keys,parsed.active)||new Set(Object.values(parsed.keys)).size!==ids.length)throw Error("Invalid ring");
   for(const [id,value] of Object.entries(parsed.keys))this.ring.set(id,decode(value,32));
   this.active=parsed.active;
  }catch{for(const value of this.ring.values())value.fill(0);this.ring.clear();throw Error("Vault local KMS configuration invalid");}
 }
 activeKeyId(){return this.active;}
 async wrap(dek:Buffer,context:SecretContext):Promise<WrappedKey>{
  if(dek.length!==32)throw Error("Invalid data key");
  return{keyId:this.active,...seal(this.ring.get(this.active)!,dek,associatedData("key-wrap",context,this.active))};
 }
 async unwrap(wrapped:WrappedKey,context:SecretContext){
  const key=this.ring.get(wrapped.keyId);if(!key)throw Error("Vault key unavailable");
  return open(key,wrapped,associatedData("key-wrap",context,wrapped.keyId),32,true);
 }
 onModuleDestroy(){for(const key of this.ring.values())key.fill(0);this.ring.clear();}
}
function environmentKeys(){try{return{active:process.env.WCP_VAULT_ACTIVE_KEY,keys:JSON.parse(process.env.WCP_VAULT_LOCAL_KEYS??"{}") as unknown};}catch{throw Error("Vault local KMS configuration invalid");}}
@Injectable()
export class EnvironmentKeyManager extends LocalKeyManager{constructor(){super(environmentKeys(),process.env.NODE_ENV==="production");}}
