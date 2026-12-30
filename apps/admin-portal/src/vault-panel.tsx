import {useState} from "react";
import {LockKeyhole,ShieldCheck,RefreshCw,History,ChevronLeft,ChevronRight,Database} from "lucide-react";
import {CorePlatformProvider,useCoreQuery,useVaultMetadataScopes} from "../../../packages/sdk/src/react.js";
import type {VaultMetadataScope,VaultMetadataRow} from "../../../packages/sdk/src/bff.js";

const fa=(n:number)=>n.toLocaleString("fa-IR");
const time=(s:string|null)=>s?new Date(s).toLocaleString("fa-IR",{dateStyle:"medium",timeStyle:"short",hourCycle:"h23"}):"—";
const envLabel=(e:VaultMetadataScope["environment"])=>e==="dev"?"توسعه":"سندباکس";
function Progress({label}:{label:string}){return <div role="status" className="vault-loading"><span className="vault-shimmer"/>{label}</div>;}
function Failure({retry}:{retry:()=>void}){return <div role="alert" className="vault-message"><strong>دریافت اطلاعات مجاز نبود یا ارتباط برقرار نشد.</strong><p>اتصال یا دسترسی خود را بررسی کنید؛ هیچ دادهٔ قبلی نمایش داده نمی‌شود.</p><button className="secondary-btn" onClick={retry}><RefreshCw size={15}/> تلاش مجدد</button></div>;}
function VersionList({scope,item}:{scope:VaultMetadataScope;item:VaultMetadataRow}){
 const [cursor,setCursor]=useState<number|undefined>(),[previous,setPrevious]=useState<(number|undefined)[]>([]);
 const query=useCoreQuery((sdk,signal)=>sdk.vaultMetadata.versions(scope.product,scope.environment,item.key,{limit:12,after:cursor},signal),[scope.product,scope.environment,item.key,cursor].join("|"));
 return <section className="vault-history" aria-label="تاریخچه نسخه‌ها">
  <div className="vault-heading"><div><h3><History size={17}/> تاریخچه نسخه‌ها</h3><code dir="ltr">{item.key}</code></div><button className="secondary-btn" onClick={query.reload}><RefreshCw size={15}/> به‌روزرسانی</button></div>
  {query.loading?<Progress label="در حال دریافت تاریخچه"/>:query.error?<Failure retry={query.reload}/>:query.data?.items.length?<div className="vault-version-list">{query.data.items.map(v=><article key={v.version} className="vault-version"><span className="vault-badge">نسخه {fa(v.version)}</span><div><small>شناسه کلید پوششی</small><code dir="ltr">{v.keyId}</code></div><div><small>ایجاد</small><span>{time(v.createdAt)}</span></div><div><small>آخرین چرخش پوشش</small><span>{time(v.rewrappedAt)}</span></div></article>)}</div>:<p className="vault-message">نسخه‌ای برای این محدوده ثبت نشده است.</p>}
  {query.data&&<div className="vault-pagination"><button className="secondary-btn" disabled={!previous.length} onClick={()=>{setCursor(previous.at(-1));setPrevious(p=>p.slice(0,-1));}}><ChevronRight size={16}/> قبلی</button><button className="secondary-btn" disabled={query.data.nextCursor===null} onClick={()=>{setPrevious(p=>[...p,cursor]);setCursor(query.data!.nextCursor!);}}>بعدی <ChevronLeft size={16}/></button></div>}
 </section>;
}
function ScopedList({scope}:{scope:VaultMetadataScope}){
 const [cursor,setCursor]=useState<string|undefined>(),[previous,setPrevious]=useState<(string|undefined)[]>([]),[selected,setSelected]=useState<string>();
 const query=useCoreQuery((sdk,signal)=>sdk.vaultMetadata.list(scope.product,scope.environment,{limit:12,after:cursor},signal),[scope.product,scope.environment,cursor].join("|"));
 const current=query.data?.items.find(s=>s.key===selected);
 function advance(after:string|undefined,history:(string|undefined)[]){setSelected(undefined);setCursor(after);setPrevious(history);}
 return <div className="vault-scope-workspace">
  <div className="vault-heading"><div><h3><Database size={18}/> فهرست اسرار</h3><p>فقط برچسب، نسخه و شناسه کلید پوششی</p></div><button className="secondary-btn" onClick={()=>{setSelected(undefined);query.reload();}}><RefreshCw size={15}/> به‌روزرسانی</button></div>
  {query.loading?<Progress label="در حال دریافت فراداده"/>:query.error?<Failure retry={query.reload}/>:query.data?.items.length?<div className="vault-item-grid">{query.data.items.map(item=><article className={"vault-item "+(selected===item.key?"selected":"")} key={item.key}><div className="vault-item-title"><LockKeyhole size={19}/><code dir="ltr">{item.key}</code></div><div className="vault-item-meta"><span className="vault-badge">نسخه {fa(item.version)}</span><div><small>شناسه کلید پوششی</small><code dir="ltr">{item.keyId}</code></div></div><small>ایجاد: {time(item.createdAt)}</small><button aria-pressed={selected===item.key} className="secondary-btn" onClick={()=>setSelected(selected===item.key?undefined:item.key)}><History size={15}/> تاریخچه نسخه‌ها</button></article>)}</div>:<div className="vault-message"><LockKeyhole size={25}/><strong>هنوز سری در این محدوده ثبت نشده است.</strong><p>ثبت و خواندن مقدار فقط از سرویس ماشینی مجاز امکان‌پذیر است.</p></div>}
  {query.data&&<div className="vault-pagination"><span>نمایش {fa(query.data.items.length)} مورد در این صفحه</span><button className="secondary-btn" disabled={!previous.length} onClick={()=>advance(previous.at(-1),previous.slice(0,-1))}><ChevronRight size={16}/> قبلی</button><button className="secondary-btn" disabled={query.data.nextCursor===null} onClick={()=>advance(query.data!.nextCursor!,[...previous,cursor])}>بعدی <ChevronLeft size={16}/></button></div>}
  {current&&<VersionList key={scope.product+"|"+scope.environment+"|"+current.key+"|"+current.version} scope={scope} item={current}/>}
 </div>;
}
function VaultMetadataContent(){
 const query=useVaultMetadataScopes(),[chosen,setChosen]=useState<string>("");
 const scopes=query.data?.items??[],id=(s:VaultMetadataScope)=>s.product+"|"+s.environment;
 const scope=scopes.find(s=>id(s)===chosen)??scopes[0];
 return <section className="workspace-card vault-workspace" aria-labelledby="vault-title">
  <div className="vault-banner"><div className="vault-lock"><ShieldCheck size={29}/></div><div><span className="vault-badge">دسترسی فقط خواندنی</span><h2 id="vault-title">فضای امن فراداده</h2><p>شناسه و تاریخچه نسخه‌ها را مشاهده کنید. مقادیر اسرار، کلیدهای رمزنگاری و عملیات تغییر هرگز در مرورگر در دسترس نیستند.</p></div></div>
  <div className="vault-heading"><div><h3>محدوده مجاز محصول</h3><p>محدوده‌ها از نشست مجاز Imbria دریافت می‌شوند.</p></div><button className="secondary-btn" onClick={()=>{setChosen("");query.reload();}}><RefreshCw size={16}/> تازه‌سازی محدوده‌ها</button></div>
  {query.loading?<Progress label="در حال دریافت محدوده‌های مجاز"/>:query.error?<Failure retry={query.reload}/>:scope?<><label className="vault-scope-select">محصول و محیط<select aria-label="محصول و محیط" value={id(scope)} onChange={e=>setChosen(e.target.value)}>{scopes.map(s=><option key={id(s)} value={id(s)}>{s.product} · {envLabel(s.environment)}</option>)}</select></label><ScopedList key={id(scope)} scope={scope}/></>:<div className="vault-message"><strong>هیچ محدودهٔ مجازی یافت نشد.</strong><p>مدیر سامانه باید منبع محصول را به‌صورت مستقل ثبت کند.</p></div>}
 </section>;
}
export function VaultPanel({scopeKey,allowed}:{scopeKey:string;allowed:boolean}){
 return allowed?<CorePlatformProvider scopeKey={scopeKey}><VaultMetadataContent key={scopeKey}/></CorePlatformProvider>:<section className="workspace-card vault-message" role="alert"><ShieldCheck size={28}/><strong>دسترسی مشاهده فراداده ثبت نشده است.</strong><p>از مدیر سازمان مجوز مشاهده مستقل این سرویس را درخواست کنید.</p></section>;
}
