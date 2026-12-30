import {randomBytes,timingSafeEqual} from "node:crypto";
import {Injectable,ServiceUnavailableException} from "@nestjs/common";
import {EnvelopeKeyManager} from "../application/ports.js";
import {associatedData,MAX_VALUE_BYTES,type Envelope,type SecretContext} from "../domain/vault.js";
import {open,seal} from "./local-key-manager.js";
@Injectable()
export class EnvelopeCipher{
 constructor(private readonly kms:EnvelopeKeyManager){}
 activeKeyId(){return this.kms.activeKeyId();}
 async encrypt(value:Buffer,context:SecretContext):Promise<Envelope>{
  const dek=randomBytes(32);
  try{if(value.length<1||value.length>MAX_VALUE_BYTES)throw Error("Invalid secret size");return{key:await this.kms.wrap(dek,context),value:seal(dek,value,associatedData("value",context))};}
  catch{throw new ServiceUnavailableException("Vault encryption unavailable");}finally{dek.fill(0);}
 }
 async decrypt(envelope:Envelope,context:SecretContext):Promise<Buffer>{
  let dek:Buffer|undefined;
  try{dek=await this.kms.unwrap(envelope.key,context);return open(dek,envelope.value,associatedData("value",context),MAX_VALUE_BYTES);}
  catch{throw new ServiceUnavailableException("Vault cryptographic material unavailable or invalid");}
  finally{dek?.fill(0);}
 }
 async matches(envelope:Envelope,context:SecretContext,expected:Buffer){
  const current=await this.decrypt(envelope,context);
  try{return current.length===expected.length&&timingSafeEqual(current,expected);}finally{current.fill(0);}
 }
 async rewrap(envelope:Envelope,context:SecretContext){
  let dek:Buffer|undefined,value:Buffer|undefined;
  try{dek=await this.kms.unwrap(envelope.key,context);
   // Authenticate payload too. Never return plaintext to the rotator.
   value=open(dek,envelope.value,associatedData("value",context),MAX_VALUE_BYTES);
   if(envelope.key.keyId===this.activeKeyId())return envelope.key;
   return await this.kms.wrap(dek,context);}
  catch{throw new ServiceUnavailableException("Vault cryptographic material unavailable or invalid");}
  finally{dek?.fill(0);value?.fill(0);}
 }
}
