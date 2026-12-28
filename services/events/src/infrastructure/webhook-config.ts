import { createHash } from "node:crypto";
import { isIP } from "node:net";
import { z } from "zod";
import { Injectable } from "@nestjs/common";
import { EndpointPolicy } from "../application/ports.js";
import { endpointKey } from "../domain/events.js";

const endpointSchema=z.object({
 organizationId:z.uuid().refine(v=>v===v.toLowerCase()),key:endpointKey,url:z.url().max(512),
}).strict();
const signingSchema=z.object({
 organizationId:z.uuid().refine(v=>v===v.toLowerCase()),endpointKey,keyId:z.string().regex(/^[A-Za-z0-9_-]{1,64}$/),
 secretHex:z.string().regex(/^[a-f0-9]{64}$/),
}).strict();

export function isPublicIPv4(address:string) {
 if(isIP(address)!==4)return false;
 const [a,b,c]=address.split(".").map(Number);
 return !(
   a===0||a===10||a===127||a>=224||
   (a===100&&b>=64&&b<=127)||(a===169&&b===254)||(a===172&&b>=16&&b<=31)||
   (a===192&&(b===168||(b===0&&(c===0||c===2))||(b===88&&c===99)))||
   (a===198&&(b===18||b===19||(b===51&&c===100)))||(a===203&&b===0&&c===113)
 );
}
export function validateEndpointUrl(value:string,allowLoopback:boolean) {
 const u = new URL(value);
 if(value!==u.href||u.username||u.password||u.search||u.hash||u.pathname.length>256||u.pathname.includes("%")
   ||u.pathname.includes("\\")||!/^\/[A-Za-z0-9._~/-]*$/.test(u.pathname))
   throw Error("Invalid webhook endpoint");
 if(allowLoopback&&u.protocol==="http:"&&u.hostname==="127.0.0.1"&&u.port)return u;
 // HTTPS only, exact DNS host (not literal, localhost or internal suffix), default TLS port.
 if(u.protocol!=="https:"||u.port||isIP(u.hostname)||
   !/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(u.hostname)||
   /\.(localhost|local|internal|test|invalid|example)$/.test(u.hostname))
   throw Error("HTTPS public DNS endpoint required");
 return u;
}
export type Endpoint = {organizationId:string; key:string; url:URL; digest:string};
export type SigningKey = z.infer<typeof signingSchema>;
const mapKey=(organizationId:string,key:string)=>organizationId+":"+key;
export class WebhookRegistry {
 readonly entries:ReadonlyMap<string,Endpoint>;
 constructor(input:unknown,readonly allowLoopback=false){
  const endpoints=z.array(endpointSchema).max(100).parse(input);
  const registry=new Map<string,Endpoint>();
  for(const ep of endpoints){
   const url=validateEndpointUrl(ep.url,allowLoopback), key=mapKey(ep.organizationId,ep.key);
   if(registry.has(key))throw Error("Duplicate webhook endpoint");
   const digest=createHash("sha256").update(JSON.stringify([ep.organizationId,ep.key,url.href])).digest("hex");
   registry.set(key,{...ep,url,digest});
  }
  this.entries=registry;
 }
 endpoint(org:string,key:string){return this.entries.get(mapKey(org,key));}
 keysFor(org:string){return [...this.entries.values()].filter(e=>e.organizationId===org).map(e=>({key:e.key}));}
}
export class SigningRegistry {
 readonly entries:ReadonlyMap<string,SigningKey>;
 constructor(input:unknown,endpoints:WebhookRegistry){
  const list=z.array(signingSchema).max(100).parse(input);
  const registry=new Map<string,SigningKey>();
  const distinctSecrets=new Set<string>();
  for(const key of list){
   const alias=mapKey(key.organizationId,key.endpointKey);
   if(registry.has(alias)||distinctSecrets.has(key.secretHex)||!endpoints.endpoint(key.organizationId,key.endpointKey))
     throw Error("Invalid signing key assignment");
   distinctSecrets.add(key.secretHex);
   registry.set(alias,key);
  }
  if(registry.size!==endpoints.entries.size)throw Error("Every configured endpoint requires one signing key");
  this.entries=registry;
 }
 keyFor(org:string,key:string){return this.entries.get(mapKey(org,key));}
}
export function registryFromEnv(){
 return new WebhookRegistry(
  JSON.parse(process.env.WCP_EVENT_ENDPOINTS??"[]"),
  process.env.NODE_ENV!=="production"&&process.env.WCP_EVENT_ALLOW_LOOPBACK==="1",
 );
}

@Injectable()
export class ConfiguredEndpointPolicy extends EndpointPolicy {
 private readonly registry=registryFromEnv();
 digestFor(org:string,key:string){return this.registry.endpoint(org,key)?.digest;}
 keysFor(org:string){return this.registry.keysFor(org);}
}
