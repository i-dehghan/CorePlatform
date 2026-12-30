import {z} from "zod";
import {CorePlatformClient,type ClientOptions} from "./index.js";
const env=z.enum(["dev","sandbox"]);
export type VaultEnvironment=z.infer<typeof env>;
const product=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/),resource=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
const secretKey=z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/).refine(v=>!v.includes("..")&&!["constructor","prototype","__proto__"].includes(v));
const version=z.number().int().min(1).max(1000),keyId=z.string().regex(/^[a-z][a-z0-9-]{2,31}$/);
const encodedValue=z.string().min(2).max(5462).regex(/^[A-Za-z0-9_-]+$/).refine(v=>{
 const b=Buffer.from(v,"base64url");try{return b.length>0&&b.length<=4096&&b.toString("base64url")===v;}finally{b.fill(0);}
});
const metadata=z.object({product,environment:env,key:secretKey,version,keyId,createdAt:z.iso.datetime(),rewrappedAt:z.iso.datetime().nullable()}).strict();
const value=metadata.extend({valueBase64:encodedValue}).strict();
const write=z.object({expectedVersion:z.number().int().min(0).max(1000),idempotencyKey:z.uuid().refine(v=>v===v.toLowerCase()),valueBase64:encodedValue}).strict();
export type VaultMetadata=z.infer<typeof metadata>;
export type VaultValue=z.infer<typeof value>;
export type VaultWrite=z.infer<typeof write>;
function safe<T>(schema:z.ZodType<T>,input:unknown):T{const result=schema.safeParse(input);if(!result.success)throw Error("Invalid vault request or response");return result.data;}
function path(p:string,e:VaultEnvironment,k?:string){
 return "/api/v1/vault/products/"+encodeURIComponent(product.parse(p))+"/environments/"+env.parse(e)+"/secrets"+(k===undefined?"":"/"+encodeURIComponent(secretKey.parse(k)));
}
function query(input?:{limit?:number;after?:string|number}){const params=new URLSearchParams();if(input?.limit!==undefined)params.set("limit",String(z.number().int().min(1).max(100).parse(input.limit)));if(input?.after!==undefined)params.set("after",String(input.after));return params.size?"?"+params.toString():"";}
function checked<T extends VaultMetadata>(row:T,p:string,e:VaultEnvironment,key?:string,v?:number):T{
 if(row.product!==p||row.environment!==e||(key!==undefined&&row.key!==key)||(v!==undefined&&row.version!==v))throw Error("Vault response scope mismatch");return row;
}
/** Node/server only; never use with browser BFF, browser storage or logs. */
export class VaultClient{
 private readonly api:CorePlatformClient;private readonly audience:string;
 constructor(options:ClientOptions){if(typeof window!=="undefined")throw Error("Vault SDK is server-only");this.api=new CorePlatformClient(options);this.audience=options.resource;}
 async products(signal?:AbortSignal){
  const result=safe(z.object({items:z.array(z.object({product,environment:env,resource}).strict()).max(300)}).strict(),await this.api.json("GET","/api/v1/vault/products",undefined,signal));
  if(result.items.some(s=>s.resource!==this.audience))throw Error("Vault response scope mismatch");return result;
 }
 async list(p:string,e:VaultEnvironment,input?:{limit?:number;after?:string},signal?:AbortSignal){
  if(input?.after!==undefined)secretKey.parse(input.after);
  const result=safe(z.object({items:z.array(metadata).max(100),nextCursor:secretKey.nullable()}).strict(),await this.api.json("GET",path(p,e)+query(input),undefined,signal));result.items.forEach(row=>checked(row,p,e));return result;
 }
 async versions(p:string,e:VaultEnvironment,k:string,input?:{limit?:number;after?:number},signal?:AbortSignal){
  if(input?.after!==undefined)version.parse(input.after);
  const result=safe(z.object({items:z.array(metadata).max(100),nextCursor:version.nullable()}).strict(),await this.api.json("GET",path(p,e,k)+"/versions"+query(input),undefined,signal));result.items.forEach(row=>checked(row,p,e,k));return result;
 }
 async write(p:string,e:VaultEnvironment,k:string,input:VaultWrite,signal?:AbortSignal):Promise<VaultMetadata>{
  const body=safe(write,input);return checked(safe(metadata,await this.api.json("POST",path(p,e,k)+"/revisions",body,signal)),p,e,k,body.expectedVersion+1);
 }
 async read(p:string,e:VaultEnvironment,k:string,signal?:AbortSignal):Promise<VaultValue>{
  return checked(safe(value,await this.api.json("GET",path(p,e,k)+"/value",undefined,signal)),p,e,k);
 }
 async rewrap(p:string,e:VaultEnvironment,k:string,v:number,expectedKeyId:string,signal?:AbortSignal):Promise<VaultMetadata>{
  return checked(safe(metadata,await this.api.json("POST",path(p,e,k)+"/versions/"+version.parse(v)+"/rewrap",{expectedKeyId:keyId.parse(expectedKeyId)},signal)),p,e,k,v);
 }
}
