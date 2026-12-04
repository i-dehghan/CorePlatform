import { html, local, output } from './helpers.js'
import '../../../packages/web-components/catalog-misc.js'

export const animateOnScroll = args => html`<wcp-animate-on-scroll>
  <p>${local(args,'This section animates when it first enters the viewport.','این بخش هنگام نخستین ورود به صفحه حرکت می‌کند.')}</p>
</wcp-animate-on-scroll>`
export const autoFocus = args => html`<wcp-auto-focus><input aria-label=${local(args,'Search projects','جست‌وجوی پروژه‌ها')}></wcp-auto-focus>`
export const bind = args => html`<wcp-bind attribute="aria-label" value=${local(args,'Search projects','جست‌وجوی پروژه‌ها')}><input></wcp-bind>`
export const blockUi = args => html`<button type="button" @click=${event=>event.currentTarget.nextElementSibling.toggleAttribute('blocked')}>
  ${local(args,'Toggle busy','تغییر وضعیت مشغول')}
</button><wcp-block-ui><section style="padding:1rem"><button type="button">${local(args,'Apply','اعمال')}</button></section>
  <span slot="message">${local(args,'Saving…','در حال ذخیره…')}</span>
</wcp-block-ui>`
export const chip = args => html`<wcp-chip removable @wcp-remove=${event=>output(event,local(args,'Removed','حذف شد'))}>
  ${local(args,'Design','طراحی')}
</wcp-chip><output></output>`
export const classNames = args => html`<style>.wcp-emphasis{font-weight:750;text-decoration:underline}</style>
  <wcp-class-names names="wcp-emphasis"><p>${local(args,'Selected workspace','فضای کاری انتخاب‌شده')}</p></wcp-class-names>`
export const fluid = args => html`<wcp-fluid><input aria-label=${local(args,'Full width input','ورودی تمام‌عرض')}></wcp-fluid>`
export const focusTrap = args => html`<wcp-focus-trap>
  <button type="button">${local(args,'First action','نخستین اقدام')}</button>
  <button type="button">${local(args,'Last action','آخرین اقدام')}</button>
</wcp-focus-trap>`
export const inplace = args => html`<wcp-inplace>
  <span slot="display">${local(args,'Edit name','ویرایش نام')}</span>
  <input aria-label=${local(args,'Name','نام')} value="Aria">
</wcp-inplace>`
export const meterGroup = args => html`<wcp-meter-group>
  <label>${local(args,'Storage','فضای ذخیره‌سازی')} <meter min="0" max="100" value="45">45%</meter></label>
  <label>${local(args,'Requests','درخواست‌ها')} <meter min="0" max="100" value="60">60%</meter></label>
</wcp-meter-group>`
export const ripple = args => html`<wcp-ripple style="display:inline-block;justify-self:start">
  <button type="button">${local(args,'Preview effect','پیش‌نمایش جلوه')}</button>
</wcp-ripple>`
export const scrollTop = args => html`<wcp-scroll-top><section style="block-size:8rem;overflow:auto" role="region"
  aria-label=${local(args,'Activities','فعالیت‌ها')} tabindex="0"><ol>
  ${Array.from({length:20},(_,index)=>html`<li>${local(args,'Activity ','فعالیت ')}${index+1}</li>`)}
</ol></section></wcp-scroll-top>`
export const styleClass = args => html`<style>.wcp-selected{font-weight:750;text-decoration:underline}</style>
  <wcp-style-class name="wcp-selected">
    <button type="button" slot="trigger" aria-pressed="false">${local(args,'Toggle emphasis','تغییر تأکید')}</button>
    <p>${local(args,'Workspace','فضای کاری')}</p>
  </wcp-style-class>`
export const terminal = args => html`<wcp-terminal @wcp-command=${event=>{
  const result=event.currentTarget.querySelector('pre')
  result.textContent += event.detail.command==='help' ? 'help, status\n' : local(args,'Command received.\n','فرمان دریافت شد.\n')
}}>
  <pre slot="output" role="log"></pre>
  <form><label>${local(args,'Command','فرمان')} <input name="command" required></label>
    <button type="submit">${local(args,'Run','اجرا')}</button>
  </form>
</wcp-terminal>`
