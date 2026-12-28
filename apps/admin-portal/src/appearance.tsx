import { useEffect, useRef, useState } from "react";
import { Palette, X } from "lucide-react";
type Theme="dark"|"light";
type PaletteName="indigo"|"teal"|"slate";
type Density="comfortable"|"compact";
type Appearance={theme:Theme;palette:PaletteName;density:Density};
const storageKey="wcp-ui-appearance";
const defaults:Appearance={theme:"dark",palette:"indigo",density:"comfortable"};
function loadAppearance():Appearance{
 try{
  const v=JSON.parse(localStorage.getItem(storageKey)??"null");
  return{
   theme:v?.theme==="light"?"light":"dark",
   palette:v?.palette==="teal"||v?.palette==="slate"?v.palette:"indigo",
   density:v?.density==="compact"?"compact":"comfortable",
  };
 }catch{return defaults;}
}
export function useAppearance(){
 const [appearance,setAppearance]=useState<Appearance>(loadAppearance);
 useEffect(()=>{
  document.documentElement.dataset.theme=appearance.theme;
  document.documentElement.dataset.palette=appearance.palette;
  document.documentElement.dataset.density=appearance.density;
  // This single bounded preference record is unrelated to identity/session.
  // Never write OAuth tokens, tenant IDs, or credentials into browser storage.
  try{localStorage.setItem(storageKey,JSON.stringify(appearance));}catch{}
 },[appearance]);
 return{
  appearance,
  setTheme:(theme:Theme)=>setAppearance(p=>({...p,theme})),
  setPalette:(palette:PaletteName)=>setAppearance(p=>({...p,palette})),
  setDensity:(density:Density)=>setAppearance(p=>({...p,density})),
  reset:()=>setAppearance(defaults),
 };
}
export function AppearanceControl({settings}:{settings:ReturnType<typeof useAppearance>}){
 const ref=useRef<HTMLDialogElement>(null);
 return <>
  <button className="icon-btn" type="button" aria-label="تنظیم ظاهر" onClick={()=>ref.current?.showModal()}><Palette size={20}/></button>
  <dialog ref={ref} className="appearance-dialog" aria-labelledby="appearance-title">
   <div className="drawer-head">
    <h2 id="appearance-title">شخصی‌سازی ظاهر</h2>
    <button className="icon-btn" aria-label="بستن تنظیم ظاهر" type="button" onClick={()=>ref.current?.close()}><X size={20}/></button>
   </div>
   <p>این انتخاب‌ها فقط ظاهر پنل را تغییر می‌دهند و تأثیری بر مجوزهای دسترسی ندارند.</p>
   <div className="appearance-fields">
    <label>پوسته<select aria-label="پوسته" value={settings.appearance.theme} onChange={e=>settings.setTheme(e.target.value==="light"?"light":"dark")}>
     <option value="dark">تیره</option><option value="light">روشن</option>
    </select></label>
    <label>رنگ اصلی<select aria-label="رنگ اصلی" value={settings.appearance.palette} onChange={e=>settings.setPalette(e.target.value==="teal"?"teal":e.target.value==="slate"?"slate":"indigo")}>
     <option value="indigo">نیلی</option><option value="teal">سبزآبی</option><option value="slate">خاکستری آبی</option>
    </select></label>
    <label>تراکم نمایش<select aria-label="تراکم نمایش" value={settings.appearance.density} onChange={e=>settings.setDensity(e.target.value==="compact"?"compact":"comfortable")}>
     <option value="comfortable">استاندارد</option><option value="compact">فشرده</option>
    </select></label>
   </div>
   <div className="appearance-actions">
    <button className="secondary-btn" type="button" onClick={settings.reset}>تنظیمات پیش‌فرض</button>
    <button className="primary-btn" type="button" onClick={()=>ref.current?.close()}>پایان</button>
   </div>
  </dialog>
 </>;
}
