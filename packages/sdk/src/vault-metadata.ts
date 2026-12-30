import {z} from "zod";

export const vaultEnvironment=z.enum(["dev","sandbox"]);
export type VaultMetadataEnvironment=z.infer<typeof vaultEnvironment>;
const product=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
const secretKey=z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/).refine(v=>!v.includes("..")&&!["constructor","prototype","__proto__"].includes(v));
const version=z.number().int().min(1).max(1000);
const scope=z.object({product,environment:vaultEnvironment}).strict();
const upstreamScope=scope.extend({resource:product}).strict();
export const vaultMetadataRow=scope.extend({
 key:secretKey,version,keyId:z.string().regex(/^[a-z][a-z0-9-]{2,31}$/),
 createdAt:z.iso.datetime(),rewrappedAt:z.iso.datetime().nullable()
}).strict();
export type VaultMetadataRow=z.infer<typeof vaultMetadataRow>;
export const vaultMetadataScopes=z.object({items:z.array(scope).max(300)}).strict();
const upstreamScopes=z.object({items:z.array(upstreamScope).max(300)}).strict();
export const vaultMetadataList=z.object({items:z.array(vaultMetadataRow).max(100),nextCursor:secretKey.nullable()}).strict();
export const vaultMetadataVersions=z.object({items:z.array(vaultMetadataRow).max(100),nextCursor:version.nullable()}).strict();
export type VaultMetadataScope=z.infer<typeof scope>;
const prefix="/api/v1/vault/products";
export function metadataRoute(path:string){
 if(path===prefix)return {kind:"products"} as const;
 const m=/^\/api\/v1\/vault\/products\/([a-z][a-z0-9-]{2,62})\/environments\/(dev|sandbox)\/secrets(?:\/([a-z][a-z0-9._-]{0,79})\/versions)?$/.exec(path);
 if(!m||m[3]&&!secretKey.safeParse(m[3]).success)return null;
 const parsed=scope.parse({product:m[1],environment:m[2]});
 return m[3]?{kind:"versions",...parsed,key:m[3]} as const:{kind:"list",...parsed} as const;
}
export function metadataQuery(path:string,search:URLSearchParams):boolean{
 const route=metadataRoute(path);if(!route)return false;
 if(route.kind==="products")return search.size===0;
 if([...search.keys()].some(k=>!["limit","after"].includes(k)||search.getAll(k).length!==1))return false;
 const limit=search.get("limit"),after=search.get("after");
 return (limit===null||/^(?:[1-9]|[1-9][0-9]|100)$/.test(limit))&&
 (after===null||(route.kind==="versions"?/^(?:[1-9][0-9]{0,2}|1000)$/.test(after):secretKey.safeParse(after).success));
}
function safe<T>(schema:z.ZodType<T>,input:unknown):T{
 const result=schema.safeParse(input);if(!result.success)throw Error("Invalid vault metadata response");return result.data;
}
/** Strict transport boundary: reject extra fields, resource mismatches and foreign scope rows.
 * Never forward upstream response bodies, resource identifiers or secret-bearing errors. */
export function projectVaultMetadata(path:string,input:unknown,audience:string){
 const route=metadataRoute(path);if(!route)throw Error("Invalid metadata route");
 if(route.kind==="products"){
  const scopes=safe(upstreamScopes,input);
  if(scopes.items.some(s=>s.resource!==audience))throw Error("Vault metadata audience mismatch");
  return {items:scopes.items.map(({product,environment})=>({product,environment}))};
 }
 const result=route.kind==="versions"?safe(vaultMetadataVersions,input):safe(vaultMetadataList,input);
 if(result.items.some(x=>x.product!==route.product||x.environment!==route.environment||route.kind==="versions"&&x.key!==route.key))throw Error("Vault metadata scope mismatch");
 return result;
}
function checkedRows<T extends {items:VaultMetadataRow[]}>(rows:T,p:string,e:VaultMetadataEnvironment,k?:string):T{
 if(rows.items.some(x=>x.product!==p||x.environment!==e||k!==undefined&&x.key!==k))throw Error("Vault metadata scope mismatch");return rows;
}
function page(input:{limit?:number;after?:string|number}){
 const params=new URLSearchParams();
 if(input.limit!==undefined)params.set("limit",String(z.number().int().min(1).max(100).parse(input.limit)));
 if(input.after!==undefined)params.set("after",String(input.after));
 return params.size?"?"+params.toString():"";
}
const scopePath=(p:string,e:VaultMetadataEnvironment)=>prefix+"/"+product.parse(p)+"/environments/"+vaultEnvironment.parse(e)+"/secrets";
export interface VaultMetadataTransport{get(path:string,signal?:AbortSignal):Promise<unknown>}
/** GET-only client; no value, write, rewrap, provider key or generic transport method exposed. */
export function createVaultMetadataClient(transport:VaultMetadataTransport){
 return {
  async products(signal?:AbortSignal){return safe(vaultMetadataScopes,await transport.get(prefix,signal));},
  async list(p:string,e:VaultMetadataEnvironment,input:{limit?:number;after?:string}={},signal?:AbortSignal){
   if(input.after!==undefined)secretKey.parse(input.after);
   return checkedRows(safe(vaultMetadataList,await transport.get(scopePath(p,e)+page(input),signal)),p,e);
  },
  async versions(p:string,e:VaultMetadataEnvironment,k:string,input:{limit?:number;after?:number}={},signal?:AbortSignal){
   if(input.after!==undefined)version.parse(input.after);
   return checkedRows(safe(vaultMetadataVersions,await transport.get(scopePath(p,e)+"/"+secretKey.parse(k)+"/versions"+page(input),signal)),p,e,k);
  }
 };
}
export type VaultMetadataClient=ReturnType<typeof createVaultMetadataClient>;
