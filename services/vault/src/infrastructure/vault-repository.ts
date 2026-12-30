import {randomUUID} from "node:crypto";
import {ConflictException,ForbiddenException,Injectable,NotFoundException} from "@nestjs/common";
import {Database,type Actor,type Sql} from "../../../../packages/runtime/src/index.js";
import {VaultStore,type ListPage,type VersionPage} from "../application/ports.js";
import {MAX_ITEMS,MAX_VERSIONS,type Scope,type Envelope,type SecretMetadata,type WriteInput,type RewrapInput} from "../domain/vault.js";
import {EnvelopeCipher} from "./envelope-cipher.js";
type Meta={key:string;version:number;key_id:string;created_at:Date|string;rewrapped_at:Date|string|null};
type Stored=Meta&{ciphertext:string;nonce:string;tag:string;wrapped_ciphertext:string;wrapped_nonce:string;wrapped_tag:string;request_key:string;actor_client_id:string};
const tuple=(s:Scope)=>[s.organizationId,s.product,s.environment];
const context=(s:Scope,key:string,version:number)=>({...s,key,version});
const metadata=(s:Scope,row:Meta):SecretMetadata=>({product:s.product,environment:s.environment,key:row.key,version:row.version,keyId:row.key_id,createdAt:new Date(row.created_at).toISOString(),rewrappedAt:row.rewrapped_at===null?null:new Date(row.rewrapped_at).toISOString()});
const envelope=(row:Stored):Envelope=>({value:{ciphertext:row.ciphertext,nonce:row.nonce,tag:row.tag},key:{keyId:row.key_id,ciphertext:row.wrapped_ciphertext,nonce:row.wrapped_nonce,tag:row.wrapped_tag}});
const metaColumns="key,version,key_id,created_at,rewrapped_at";
const allColumns=metaColumns+",ciphertext,nonce,tag,wrapped_ciphertext,wrapped_nonce,wrapped_tag,request_key,actor_client_id";
@Injectable()
export class VaultRepository extends VaultStore{
 constructor(private readonly db:Database,private readonly cipher:EnvelopeCipher){super();}
 private machine(a:Actor,s:Scope){
  if(a.kind!=="machine"||a.organizationId!==s.organizationId||a.resource!==s.resource)throw new ForbiddenException("Wrong vault principal");
 }
 private async binding(q:Sql,s:Scope,write=false,lock=false){
  if(write)await q.query(`INSERT INTO vault_scopes(organization_id,product,environment,resource,issuer)
   VALUES($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING`,[...tuple(s),s.resource,s.issuer]);
  const [binding]=await q.query<{resource:string;issuer:string}>(`SELECT resource,issuer FROM vault_scopes
   WHERE organization_id=$1 AND product=$2 AND environment=$3`+(lock?" FOR UPDATE":""),tuple(s));
  if(!binding){if(write)throw new ConflictException("Vault scope unavailable");return false;}
  if(binding.resource!==s.resource||binding.issuer!==s.issuer)throw new ForbiddenException("Stored vault scope differs from operator configuration");
  return true;
 }
 private async head(q:Sql,s:Scope,key:string){
  const [row]=await q.query<{current_version:number}>(`SELECT current_version FROM vault_heads WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4`,[...tuple(s),key]);return row;
 }
 private async audit(q:Sql,a:Actor,s:Scope,key:string,version:number,action:"write"|"read"|"rewrap",keyId:string,previousKeyId:string|null=null){
  await q.query(`INSERT INTO vault_audit(id,organization_id,product,environment,key,version,actor_client_id,action,key_id,previous_key_id)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)`,[randomUUID(),...tuple(s),key,version,a.clientId,action,keyId,previousKeyId]);
 }
 async list(s:Scope,p:ListPage){
  if(!await this.binding(this.db,s))return{items:[],nextCursor:null};
  // Deliberately project metadata only; do not select either encryption payload.
  const rows=await this.db.query<Meta>(`SELECT v.key,v.version,v.key_id,v.created_at,v.rewrapped_at FROM vault_heads h
   JOIN vault_versions v ON v.organization_id=h.organization_id AND v.product=h.product AND v.environment=h.environment AND v.key=h.key AND v.version=h.current_version
   WHERE h.organization_id=$1 AND h.product=$2 AND h.environment=$3 AND ($4::text IS NULL OR h.key>$4)
   ORDER BY h.key LIMIT $5`,[...tuple(s),p.after??null,p.limit+1]);
  return{items:rows.slice(0,p.limit).map(r=>metadata(s,r)),nextCursor:rows.length>p.limit?rows[p.limit-1].key:null};
 }
 async versions(s:Scope,key:string,p:VersionPage){
  if(!await this.binding(this.db,s)||!await this.head(this.db,s,key))throw new NotFoundException("Secret not found");
  const rows=await this.db.query<Meta>(`SELECT ${metaColumns} FROM vault_versions
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND ($5::integer IS NULL OR version>$5)
   ORDER BY version LIMIT $6`,[...tuple(s),key,p.after??null,p.limit+1]);
  return{items:rows.slice(0,p.limit).map(r=>metadata(s,r)),nextCursor:rows.length>p.limit?rows[p.limit-1].version:null};
 }
 async write(a:Actor,s:Scope,key:string,input:WriteInput){
  this.machine(a,s);const bytes=Buffer.from(input.valueBase64,"base64url");
  try{return await this.db.tx(async q=>{
   await this.binding(q,s,true,true);
   const [old]=await q.query<Stored>(`SELECT ${allColumns} FROM vault_versions WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND request_key=$5`,[...tuple(s),key,input.idempotencyKey]);
   if(old){
    // No password-guessable plaintext digest at rest.
    if(old.actor_client_id!==a.clientId||old.version!==input.expectedVersion+1||!await this.cipher.matches(envelope(old),context(s,key,old.version),bytes))throw new ConflictException("Idempotency key already used");
    return metadata(s,old);
   }
   const h=await this.head(q,s,key);
   if((h?.current_version??0)!==input.expectedVersion)throw new ConflictException("Version changed; reload metadata");
   if(input.expectedVersion>=MAX_VERSIONS)throw new ConflictException("Version limit reached");
   if(!h){
    const [count]=await q.query<{n:string}>(`SELECT count(*)::text AS n FROM vault_heads WHERE organization_id=$1 AND product=$2 AND environment=$3`,tuple(s));
    if(Number(count.n)>=MAX_ITEMS)throw new ConflictException("Secret limit reached");
    await q.query(`INSERT INTO vault_heads(organization_id,product,environment,key,current_version) VALUES($1,$2,$3,$4,0)`,[...tuple(s),key]);
   }
   const next=input.expectedVersion+1,encrypted=await this.cipher.encrypt(bytes,context(s,key,next));
   const [row]=await q.query<Meta>(`INSERT INTO vault_versions(organization_id,product,environment,key,version,key_id,ciphertext,nonce,tag,wrapped_ciphertext,wrapped_nonce,wrapped_tag,request_key,actor_client_id)
    VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING ${metaColumns}`,[...tuple(s),key,next,encrypted.key.keyId,encrypted.value.ciphertext,encrypted.value.nonce,encrypted.value.tag,encrypted.key.ciphertext,encrypted.key.nonce,encrypted.key.tag,input.idempotencyKey,a.clientId]);
   const [updated]=await q.query(`UPDATE vault_heads SET current_version=$5 WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND current_version=$6 RETURNING current_version`,[...tuple(s),key,next,input.expectedVersion]);
   if(!updated)throw new ConflictException("Version changed");
   await this.audit(q,a,s,key,next,"write",row.key_id);return metadata(s,row);
  });}finally{bytes.fill(0);}
 }
 async read(a:Actor,s:Scope,key:string){
  this.machine(a,s);return this.db.tx(async q=>{
   // Serialize audited read against rotation; audit failure denies disclosure.
   if(!await this.binding(q,s,false,true))throw new NotFoundException("Secret not found");
   const head=await this.head(q,s,key);if(!head)throw new NotFoundException("Secret not found");
   const [row]=await q.query<Stored>(`SELECT ${allColumns} FROM vault_versions WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND version=$5`,[...tuple(s),key,head.current_version]);
   if(!row)throw new NotFoundException("Secret not found");
   const value=await this.cipher.decrypt(envelope(row),context(s,key,row.version));
   try{await this.audit(q,a,s,key,row.version,"read",row.key_id);return{...metadata(s,row),valueBase64:value.toString("base64url")};}
   finally{value.fill(0);}
  });
 }
 async rewrap(a:Actor,s:Scope,key:string,version:number,input:RewrapInput){
  this.machine(a,s);return this.db.tx(async q=>{
   if(!await this.binding(q,s,false,true))throw new NotFoundException("Secret not found");
   const [row]=await q.query<Stored>(`SELECT ${allColumns} FROM vault_versions WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND version=$5`,[...tuple(s),key,version]);
   if(!row)throw new NotFoundException("Secret version not found");
   if(row.key_id!==input.expectedKeyId)throw new ConflictException("Wrapping key changed; reload metadata");
   const wrapped=await this.cipher.rewrap(envelope(row),context(s,key,version));
   if(wrapped.keyId===row.key_id)return metadata(s,row);
   const [updated]=await q.query<Meta>(`UPDATE vault_versions SET key_id=$6,wrapped_ciphertext=$7,wrapped_nonce=$8,wrapped_tag=$9,rewrapped_at=now()
    WHERE organization_id=$1 AND product=$2 AND environment=$3 AND key=$4 AND version=$5 AND key_id=$10 RETURNING ${metaColumns}`,
    [...tuple(s),key,version,wrapped.keyId,wrapped.ciphertext,wrapped.nonce,wrapped.tag,row.key_id]);
   if(!updated)throw new ConflictException("Wrapping key changed");
   await this.audit(q,a,s,key,version,"rewrap",updated.key_id,row.key_id);return metadata(s,updated);
  });
 }
}
