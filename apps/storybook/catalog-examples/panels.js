import { html, local } from './helpers.js'
import '../../../packages/web-components/catalog-panels.js'
export const panel = args => html`<wcp-panel>
  <span slot="heading">${local(args,'Project notes','یادداشت‌های پروژه')}</span>
  <p>${local(args,'Ready for review.','آمادهٔ بازبینی است.')}</p>
</wcp-panel>`
export const scrollArea = args => html`<wcp-scroll-area style="--wcp-scroll-height:8rem"><ol>
  ${Array.from({length:15},(_,index)=>html`<li>${local(args,'Activity ','فعالیت ')}${index+1}</li>`)}
</ol></wcp-scroll-area>`
export const splitter = args => html`<wcp-splitter value="50">
  <p slot="start">${local(args,'Source','مبدأ')}</p><p>${local(args,'Preview','پیش‌نمایش')}</p>
</wcp-splitter>`
export const stepper = args => html`<wcp-stepper>
  <p>${local(args,'Enter profile details','اطلاعات پروفایل را وارد کنید')}</p>
  <p>${local(args,'Review permissions','مجوزها را بازبینی کنید')}</p>
  <p>${local(args,'Confirm changes','تغییرات را تأیید کنید')}</p>
</wcp-stepper>`
