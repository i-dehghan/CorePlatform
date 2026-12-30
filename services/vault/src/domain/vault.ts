import {z} from "zod";
export const productKey=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
export const environment=z.enum(["dev","sandbox"]);
export type Environment=z.infer<typeof environment>;
export const resourceKey=z.string().regex(/^[a-z][a-z0-9-]{2,62}$/);
export const secretKey=z.string().regex(/^[a-z][a-z0-9._-]{0,79}$/)
 .refine(v=>!v.includes("..")&&!["constructor","prototype","__proto__"].includes(v));
export const keyId=z.string().regex(/^[a-z][a-z0-9-]{2,31}$/);
export const MAX_ITEMS=200,MAX_VERSIONS=1000,MAX_VALUE_BYTES=4096;
const idempotencyKey=z.uuid().refine(v=>v===v.toLowerCase());
export const encodedValue=z.string().min(2).max(Math.ceil(MAX_VALUE_BYTES*4/3))
 .regex(/^[A-Za-z0-9_-]+$/).refine(v=>{
  const b=Buffer.from(v,"base64url");
  try{return b.length>0&&b.length<=MAX_VALUE_BYTES&&b.toString("base64url")===v;}
  finally{b.fill(0);}
 });
export const writeInput=z.object({expectedVersion:z.number().int().min(0).max(MAX_VERSIONS),idempotencyKey,valueBase64:encodedValue}).strict();
export const rewrapInput=z.object({expectedKeyId:keyId}).strict();
export const page=z.object({limit:z.coerce.number().int().min(1).max(100).default(25),after:secretKey.optional()}).strict();
export const versionPage=z.object({limit:z.coerce.number().int().min(1).max(100).default(25),after:z.coerce.number().int().min(1).max(MAX_VERSIONS).optional()}).strict();
export type Scope={issuer:string;organizationId:string;product:string;environment:Environment;resource:string};
export type SecretContext=Scope&{key:string;version:number};
export type WriteInput=z.infer<typeof writeInput>;
export type RewrapInput=z.infer<typeof rewrapInput>;
export type CipherPart={nonce:string;tag:string;ciphertext:string};
export type WrappedKey=CipherPart&{keyId:string};
export type Envelope={key:WrappedKey;value:CipherPart};
export type SecretMetadata={product:string;environment:Environment;key:string;version:number;keyId:string;createdAt:string;rewrappedAt:string|null};
export type SecretValue=SecretMetadata&{valueBase64:string};
export function associatedData(purpose:"value"|"key-wrap",context:SecretContext,keyVersion?:string){
 return Buffer.from(JSON.stringify(["wcp-vault-envelope-v1",purpose,context.issuer,context.organizationId,context.product,
  context.environment,context.resource,context.key,context.version,keyVersion??null]),"utf8");
}
