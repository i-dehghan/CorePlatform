import { randomUUID } from "node:crypto";
import { ConflictException,ForbiddenException,Injectable,NotFoundException,Optional } from "@nestjs/common";
import { Database,type Sql,type Actor } from "../../../../packages/runtime/src/index.js";
import { EnvironmentChangeRoutes } from "./change-event-routes.js";
import { ConfigurationStore,type ListPage,type HistoryPage } from "../application/ports.js";
import {
 actorKey,requestDigest,MAX_ITEMS,MAX_REVISIONS,
 type Scope,type Kind,type Revision,type Definition,type Change,type RollbackInput,type SettingDefinition,
} from "../domain/configuration.js";

type Row={
 key:string;kind:Kind;version:number;definition:Definition;actor:string;
 action:"set"|"rollback";source_version:number|null;reason:string|null;created_at:Date|string;request_digest:string;
};
type Head={current_version:number;value_type:string|null};
const tuple=(s:Scope)=>[s.organizationId,s.product,s.environment];
const view=(r:Row):Revision=>({key:r.key,kind:r.kind,version:r.version,definition:r.definition,enabled:r.definition.enabled,
 ...(r.kind==="flag"?{rolloutPercent:(r.definition as import("../domain/configuration.js").FlagDefinition).rolloutPercent}:
  {settingType:(r.definition as SettingDefinition).type,settingValue:(r.definition as SettingDefinition).value}),actor:r.actor,
 action:r.action,sourceVersion:r.source_version,reason:r.reason,createdAt:r.created_at});
@Injectable()
export class ConfigurationRepository extends ConfigurationStore {
 constructor(private readonly db:Database,@Optional() private readonly changeRoutes?:EnvironmentChangeRoutes){super();}
 private async binding(q:Sql,s:Scope,write=false){
  if(write)await q.query(`INSERT INTO configuration_scopes(organization_id,product,environment,resource)
    VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING`,[...tuple(s),s.resource]);
  const [binding]=await q.query<{resource:string}>(`SELECT resource FROM configuration_scopes
    WHERE organization_id=$1 AND product=$2 AND environment=$3`+(write?" FOR UPDATE":""),tuple(s));
  if(!binding){
   if(write)throw new ConflictException("Product environment binding unavailable");
   return false;
  }
  if(binding.resource!==s.resource)throw new ForbiddenException("Stored product environment binding differs from operator configuration");
  return true;
 }
 private async head(q:Sql,s:Scope,k:Kind,key:string){
  const [h]=await q.query<Head>(`SELECT current_version,value_type FROM configuration_heads
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4 AND key=$5`,[...tuple(s),k,key]);
  return h;
 }
 private async revision(q:Sql,s:Scope,k:Kind,key:string,version:number){
  const [r]=await q.query<Row>(`SELECT * FROM configuration_revisions
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4 AND key=$5 AND version=$6`,[...tuple(s),k,key,version]);
  return r;
 }
 private async replay(q:Sql,s:Scope,k:Kind,key:string,requestKey:string,digest:string){
  const [r]=await q.query<Row>(`SELECT * FROM configuration_revisions
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4 AND key=$5 AND request_key=$6`,[...tuple(s),k,key,requestKey]);
  if(r&&r.request_digest!==digest)throw new ConflictException("Idempotency key already used for a different request");
  return r?view(r):undefined;
 }
 private async append(q:Sql,a:Actor,s:Scope,k:Kind,key:string,input:{
  expectedVersion:number;idempotencyKey:string;definition:Definition;digest:string;action:"set"|"rollback";sourceVersion:number|null;reason:string|null;
 }){
  const next=input.expectedVersion+1;
  if(next>MAX_REVISIONS)throw new ConflictException("Revision limit reached");
  const [r]=await q.query<Row>(`INSERT INTO configuration_revisions(organization_id,product,environment,kind,key,
   version,definition,actor,action,source_version,reason,request_key,request_digest)
   VALUES($1,$2,$3,$4,$5,$6,$7::jsonb,$8,$9,$10,$11,$12,$13) RETURNING *`,
   [...tuple(s),k,key,next,JSON.stringify(input.definition),actorKey(a),input.action,input.sourceVersion,input.reason,input.idempotencyKey,input.digest]);
  const [updated]=await q.query<{current_version:number}>(`UPDATE configuration_heads SET current_version=$6
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4 AND key=$5 AND current_version=$7 RETURNING current_version`,
   [...tuple(s),k,key,next,input.expectedVersion]);
  if(!updated)throw new ConflictException("Revision changed; reload settings");
  const route=this.changeRoutes?.find(s);
  if(route)await q.query(`INSERT INTO configuration_change_outbox
   (organization_id,product,environment,kind,key,version,event_id,source_resource,route_digest)
   VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9)`,[...tuple(s),k,key,next,randomUUID(),s.resource,this.changeRoutes!.digest(route)]);
  return view(r);
 }
 async changeStatus(s:Scope){
  const counts={pending:0,leased:0,delivered:0,dead:0};
  if(await this.binding(this.db,s)){
   const rows=await this.db.query<{state:keyof typeof counts;n:string}>(`SELECT state,count(*)::text AS n FROM configuration_change_outbox
    WHERE organization_id=$1 AND product=$2 AND environment=$3 AND source_resource=$4 GROUP BY state`,[...tuple(s),s.resource]);
   for(const row of rows)counts[row.state]=Number(row.n);
  }
  return {product:s.product,environment:s.environment,enabled:!!this.changeRoutes?.find(s),counts};
 }
 async current(s:Scope,k:Kind,key:string){
  if(!await this.binding(this.db,s))return undefined;
  const [r]=await this.db.query<Row>(`SELECT r.* FROM configuration_heads h JOIN configuration_revisions r
   ON r.organization_id=h.organization_id AND r.product=h.product AND r.environment=h.environment AND r.kind=h.kind AND r.key=h.key AND r.version=h.current_version
   WHERE h.organization_id=$1 AND h.product=$2 AND h.environment=$3 AND h.kind=$4 AND h.key=$5`,[...tuple(s),k,key]);
  return r?view(r):undefined;
 }
 async list(s:Scope,k:Kind,p:ListPage){
  if(!await this.binding(this.db,s))return{items:[],nextCursor:null};
  const rows=await this.db.query<Row>(`SELECT r.* FROM configuration_heads h JOIN configuration_revisions r
   ON r.organization_id=h.organization_id AND r.product=h.product AND r.environment=h.environment AND r.kind=h.kind AND r.key=h.key AND r.version=h.current_version
   WHERE h.organization_id=$1 AND h.product=$2 AND h.environment=$3 AND h.kind=$4 AND ($5::text IS NULL OR h.key>$5)
   ORDER BY h.key LIMIT $6`,[...tuple(s),k,p.after??null,p.limit+1]);
  return{items:rows.slice(0,p.limit).map(view),nextCursor:rows.length>p.limit?rows[p.limit-1].key:null};
 }
 async history(s:Scope,k:Kind,key:string,p:HistoryPage){
  if(!await this.binding(this.db,s)||!await this.head(this.db,s,k,key))throw new NotFoundException("Configuration item not found");
  const rows=await this.db.query<Row>(`SELECT * FROM configuration_revisions
   WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4 AND key=$5 AND ($6::integer IS NULL OR version>$6)
   ORDER BY version LIMIT $7`,[...tuple(s),k,key,p.after??null,p.limit+1]);
  return{items:rows.slice(0,p.limit).map(view),nextCursor:rows.length>p.limit?rows[p.limit-1].version:null};
 }
 async set(a:Actor,s:Scope,k:Kind,key:string,input:Change){
  const digest=requestDigest(a,input,"set");
  return this.db.tx(async(q)=>{
   await this.binding(q,s,true);
   const replay=await this.replay(q,s,k,key,input.idempotencyKey,digest);
   if(replay)return replay;
   const h=await this.head(q,s,k,key);
   if((h?.current_version??0)!==input.expectedVersion)throw new ConflictException("Revision changed; reload settings");
   const valueType=k==="setting"?(input.definition as SettingDefinition).type:null;
   if(h&&h.value_type!==valueType)throw new ConflictException("Setting value type is immutable");
   if(!h){
    const [count]=await q.query<{n:string}>(`SELECT count(*)::text AS n FROM configuration_heads
     WHERE organization_id=$1 AND product=$2 AND environment=$3 AND kind=$4`,[...tuple(s),k]);
    if(Number(count.n)>=MAX_ITEMS)throw new ConflictException("Configuration item limit reached");
    await q.query(`INSERT INTO configuration_heads(organization_id,product,environment,kind,key,value_type)
     VALUES($1,$2,$3,$4,$5,$6)`,[...tuple(s),k,key,valueType]);
   }
   return this.append(q,a,s,k,key,{...input,digest,action:"set",sourceVersion:null,reason:null});
  });
 }
 async rollback(a:Actor,s:Scope,k:Kind,key:string,input:RollbackInput){
  const digest=requestDigest(a,input,"rollback");
  return this.db.tx(async(q)=>{
   await this.binding(q,s,true);
   const replay=await this.replay(q,s,k,key,input.idempotencyKey,digest);
   if(replay)return replay;
   const h=await this.head(q,s,k,key);
   if(!h)throw new NotFoundException("Configuration item not found");
   if(h.current_version!==input.expectedVersion)throw new ConflictException("Revision changed; reload settings");
   if(input.targetVersion>=h.current_version)throw new ConflictException("Rollback must target an earlier revision");
   const r=await this.revision(q,s,k,key,input.targetVersion);
   if(!r)throw new NotFoundException("Configuration revision not found");
   return this.append(q,a,s,k,key,{
    expectedVersion:input.expectedVersion,idempotencyKey:input.idempotencyKey,digest,definition:r.definition,
    action:"rollback",sourceVersion:input.targetVersion,reason:input.reason,
   });
  });
 }
}
