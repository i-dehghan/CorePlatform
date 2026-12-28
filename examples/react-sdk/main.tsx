import React,{useState} from "react";
import {createRoot} from "react-dom/client";
import {CorePlatformProvider,useCorePlatform,useCoreQuery,useCoreMutation} from "../../packages/sdk/src/react";
import type {TicketInput} from "../../packages/sdk/src/features";
import "./style.css";
function Panel(){
 const {theme}=useCorePlatform(), [title,setTitle]=useState(""), [message,setMessage]=useState("");
 const tickets=useCoreQuery((sdk,signal)=>sdk.ticketing.tickets({limit:20},signal),"tickets");
 const events=useCoreQuery((sdk,signal)=>sdk.events.records({limit:10},signal),"events");
 const configuration=useCoreQuery((sdk,signal)=>sdk.configuration.products(signal),"configuration");
 const createTicket=useCoreMutation((sdk,input:TicketInput,signal)=>sdk.ticketing.createTicket(input,signal));
 const submit=(e:React.FormEvent)=>{e.preventDefault();void createTicket.run({idempotencyKey:crypto.randomUUID(),title,message}).then(()=>{setTitle("");setMessage("");tickets.reload();}).catch(()=>{});};
 return <main dir={theme?.direction??"rtl"} style={{"--accent":theme?.accentColor??"#513ddc"} as React.CSSProperties}>
 <header><span>CORE PLATFORM · React SDK</span><h1>فضای عملیات سازمان</h1><p>اتصال به سرویس‌های مستقل و احراز هویت سازمانی؛ بدون ذخیره توکن در مرورگر.</p></header>
 <section className="card"><h2>تیکت‌های من</h2>{tickets.loading?<p role="status">دریافت تیکت‌ها...</p>:tickets.error?<p role="alert">نشست سرویس معتبر نیست.</p>:<ul>{tickets.data?.items.map(t=><li key={t.id}><bdi>{t.title}</bdi><small>{t.status}</small></li>)}</ul>}<button onClick={tickets.reload}>بروزرسانی تیکت‌ها</button></section>
 <section className="card"><h2>ثبت درخواست پشتیبانی</h2><form onSubmit={submit}><label htmlFor="title">عنوان</label><input id="title" value={title} required onChange={e=>setTitle(e.target.value)}/><label htmlFor="message">شرح درخواست</label><textarea id="message" value={message} required onChange={e=>setMessage(e.target.value)}/><button disabled={createTicket.loading}>ثبت</button></form>{createTicket.error?<p role="alert">ثبت ناموفق بود.</p>:createTicket.data?<p role="status">درخواست ثبت شد.</p>:null}</section>
 <section className="card"><h2>رویدادها</h2>{events.loading?<p role="status">دریافت رویدادها...</p>:events.error?<p role="alert">رویدادها در دسترس نیستند.</p>:<ul>{events.data?.items.map(e=><li key={e.eventId}><bdi>{e.type}</bdi></li>)}</ul>}</section>
 <section className="card"><h2>پیکربندی محصولات</h2>{configuration.loading?<p role="status">دریافت پیکربندی...</p>:configuration.error?<p role="alert">پیکربندی در دسترس نیست.</p>:<ul>{configuration.data?.items.map(c=><li key={c.product+":"+c.environment}><bdi>{c.product}</bdi><small>{c.environment}</small></li>)}</ul>}</section>
 </main>
}
function App(){const[scope,setScope]=useState("session-a"),[theme,setTheme]=useState("#513ddc");return <><nav><button onClick={()=>setScope(x=>x==="session-a"?"session-b":"session-a")}>تغییر نشست</button><button onClick={()=>setTheme(x=>x==="#513ddc"?"#155e75":"#513ddc")}>تغییر رنگ</button></nav><CorePlatformProvider scopeKey={scope} theme={{direction:"rtl",locale:"fa-IR",accentColor:theme}}><Panel/></CorePlatformProvider></>}
createRoot(document.getElementById("root")!).render(<App/>);
