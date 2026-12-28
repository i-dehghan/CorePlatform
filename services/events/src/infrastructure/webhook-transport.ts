import http from "node:http";
import https from "node:https";
import { lookup } from "node:dns/promises";
import type { LookupFunction } from "node:net";
import { signature } from "../domain/events.js";
import { isPublicIPv4,type Endpoint,type SigningKey } from "./webhook-config.js";

export type DeliveryResult={ok:true}|{ok:false;retry:boolean;code:string};
export function classifyStatus(status:number):DeliveryResult{
 if(status>=200&&status<300)return{ok:true};
 const retry=status===408||status===425||status===429||(status>=500&&status<=599);
 return{ok:false,retry,code:"http_"+status};
}
export function selectPublicAddress(addresses:{address:string;family:number}[]){
 if(!addresses.length||addresses.some(a=>a.family!==4||!isPublicIPv4(a.address)))
  throw Error("unsafe_dns");
 return addresses[0].address;
}
async function publicAddress(hostname:string){
 let timer:ReturnType<typeof setTimeout>|undefined;
 try{
  return selectPublicAddress(await Promise.race([
   lookup(hostname,{family:4,all:true,verbatim:true}),
   new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("dns_timeout")),2000);}),
  ]));
 }finally{if(timer)clearTimeout(timer);}
}
/** Fixed destination only, no ambient proxy credentials, redirect, or DNS re-resolution. */
export async function sendWebhook(ep:Endpoint,key:SigningKey,body:string,deliveryId:string):Promise<DeliveryResult>{
 const u=ep.url;
 let address:string;
 try{
  address=u.protocol==="https:"?await publicAddress(u.hostname):"127.0.0.1";
 }catch(e){
  const unsafe=e instanceof Error&&e.message==="unsafe_dns";
  return{ok:false,retry:!unsafe,code:unsafe?"unsafe_dns":"dns_unavailable"};
 }
 // Pin the already checked public IPv4 address, retaining original hostname
 // for Host / TLS certificate verification and disabling connection pooling.
 const pinned:LookupFunction=(_host,_options,callback)=>callback(null,address,4);
 const timestamp=String(Math.floor(Date.now()/1000));
 const headers={
  "content-type":"application/cloudevents+json","content-length":Buffer.byteLength(body),
  "x-wcp-delivery-id":deliveryId,"x-wcp-key-id":key.keyId,
  "x-wcp-timestamp":timestamp,"x-wcp-signature":signature(key.secretHex,timestamp,body),
 };
 return new Promise(resolve=>{
  let settled=false;
  const finish=(result:DeliveryResult)=>{if(!settled){settled=true;clearTimeout(timer);resolve(result);}};
  const request=(u.protocol==="https:"?https:http).request(u,{
   method:"POST",headers,agent:false,family:4,lookup:pinned,
   ...(u.protocol==="https:"?{servername:u.hostname,rejectUnauthorized:true}:{}),
  },response=>{
   // Status headers are the acknowledgement; response bytes are never stored,
   // parsed or forwarded. Close promptly to bound untrusted response bodies.
   finish(classifyStatus(response.statusCode??502));
   response.destroy();
  });
  const timer=setTimeout(()=>{finish({ok:false,retry:true,code:"transport_timeout"});request.destroy();},6000);
  request.once("error",(error:NodeJS.ErrnoException)=>{
   const tlsError=typeof error.code==="string"&&(/^(ERR_TLS_|CERT_|DEPTH_ZERO_|SELF_SIGNED_|UNABLE_TO_VERIFY_|UNABLE_TO_GET_ISSUER_)/.test(error.code));
   finish({ok:false,retry:!tlsError,code:tlsError?"tls_denied":"transport_error"});
  });
  request.end(body);
 });
}
