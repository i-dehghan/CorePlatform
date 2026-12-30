import {createVaultMetadataClient,metadataQuery} from "./vault-metadata.js";
import {capabilityFeatures,type FeatureTransport} from "./features.js";
export class CoreBffError extends Error{
 constructor(readonly status:number,readonly requestId:string|null,readonly code:string){super(code);this.name="CoreBffError";}
}
export interface CoreBffOptions{origin?:string;timeoutMs?:number;transport?:typeof fetch}
export function createCoreBffClient({origin=globalThis.location?.origin,timeoutMs=12000,transport=fetch}:CoreBffOptions={}){
 if(!origin)throw new TypeError("BFF origin required");
 const u=new URL(origin);
 if(u.username||u.password||u.search||u.hash||u.pathname!=="/"||!(u.protocol==="https:"||u.protocol==="http:"&&["127.0.0.1","localhost","[::1]"].includes(u.hostname)))throw new TypeError("Invalid trusted BFF origin");
 if(typeof window!=="undefined"&&window.location.origin!==u.origin)throw new TypeError("BFF must be same-origin");
 if(!Number.isInteger(timeoutMs)||timeoutMs<100||timeoutMs>30000)throw new TypeError("Invalid timeout");
 const adapter:FeatureTransport={async json(service,method,path,body,signal){
  const prefix="/api/v1/"+service;
  if(!path.startsWith(prefix)||!["/","?",undefined].includes(path[prefix.length]))throw new TypeError("Mismatched service path");
  const timeout=AbortSignal.timeout(timeoutMs);
  // Existing portal enforces exact request Origin on all non-GET operations.
  // Browser sends this itself; never forge Origin or set bearer, resource, tenant, client or API key headers.
  let response:Response;
  try{
   response=await transport(u.origin+"/bff/api/"+service+path.slice(prefix.length),{
    method,headers:{accept:"application/json",...(body===undefined?{}:{"content-type":"application/json"})},
    credentials:"same-origin",redirect:"error",cache:"no-store",signal:signal?AbortSignal.any([signal,timeout]):timeout,
    ...(body===undefined?{}:{body:JSON.stringify(body)})
   });
  }catch{throw new CoreBffError(0,null,signal?.aborted?"aborted":timeout.aborted?"timeout":"network_error");}
  if(!response.ok){await response.body?.cancel();throw new CoreBffError(response.status,response.headers.get("x-request-id"),"request_failed");}
  if(response.status===204)return undefined as never;
  if(!response.headers.get("content-type")?.includes("json"))throw new CoreBffError(response.status,response.headers.get("x-request-id"),"invalid_response");
  try{return await response.json();}catch{throw new CoreBffError(response.status,response.headers.get("x-request-id"),"invalid_response");}
 }};
 const vaultMetadata=createVaultMetadataClient({async get(path,signal){
  const parsed=new URL(path,u.origin);
  if(parsed.origin!==u.origin||!metadataQuery(parsed.pathname,parsed.searchParams))throw new TypeError("Invalid vault metadata route");
  const timeout=AbortSignal.timeout(timeoutMs);
  let response:Response;
  try{response=await transport(u.origin+"/bff/api/vault"+parsed.pathname.slice("/api/v1/vault".length)+parsed.search,{
   method:"GET",headers:{accept:"application/json"},credentials:"same-origin",redirect:"error",cache:"no-store",
   signal:signal?AbortSignal.any([signal,timeout]):timeout
  });}catch{throw new CoreBffError(0,null,signal?.aborted?"aborted":timeout.aborted?"timeout":"network_error");}
  if(!response.ok){await response.body?.cancel();throw new CoreBffError(response.status,response.headers.get("x-request-id"),"request_failed");}
  if(!response.headers.get("content-type")?.includes("json"))throw new CoreBffError(response.status,null,"invalid_response");
  try{return await response.json();}catch{throw new CoreBffError(response.status,null,"invalid_response");}
 }});
 return {...capabilityFeatures(adapter),vaultMetadata};
}

export type CoreBffClient=ReturnType<typeof createCoreBffClient>;
export type {VaultMetadataEnvironment,VaultMetadataScope,VaultMetadataRow,VaultMetadataClient} from "./vault-metadata.js";
