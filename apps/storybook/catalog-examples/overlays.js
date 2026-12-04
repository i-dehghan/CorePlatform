import { html, local, output } from './helpers.js'
import '../../../packages/web-components/catalog-overlays.js'

const result = html`<output></output>`
export const popover = args => html`<wcp-popover>
  <span slot="trigger">${local(args,'Show notes','نمایش یادداشت')}</span>
  <p>${local(args,'The review is scheduled for Monday.','بازبینی برای دوشنبه برنامه‌ریزی شده است.')}</p>
</wcp-popover>`
export const confirmPopup = args => html`<wcp-confirm-popup @wcp-confirm=${event=>output(event,event.detail.accepted)}>
  <span slot="trigger">${local(args,'Review action','بازبینی عملیات')}</span>
  <p>${local(args,'Apply this change?','این تغییر اعمال شود؟')}</p>
</wcp-confirm-popup>${result}`
export const splitButton = args => html`<wcp-split-button @wcp-action=${event=>output(event,event.detail.action)}>
  <span slot="primary">${local(args,'Export','خروجی')}</span><span slot="trigger">${local(args,'Formats','قالب‌ها')}</span>
  <button type="button" data-action="csv">CSV</button><button type="button" data-action="json">JSON</button>
</wcp-split-button>${result}`
export const speedDial = args => html`<wcp-speed-dial @wcp-action=${event=>output(event,event.detail.action)} style="justify-self:end">
  <span slot="trigger">${local(args,'New action','اقدام تازه')}</span>
  <button type="button" data-action="task">${local(args,'New task','کار تازه')}</button>
  <button type="button" data-action="project">${local(args,'New project','پروژهٔ تازه')}</button>
</wcp-speed-dial>${result}`
export const contextMenu = args => html`<wcp-context-menu @wcp-action=${event=>output(event,event.detail.action)}>
  <button type="button" slot="target" aria-haspopup="true">${local(args,'Open actions with right click','برای عملیات راست‌کلیک کنید')}</button>
  <button type="button" data-action="inspect">${local(args,'Inspect','بررسی')}</button>
</wcp-context-menu>${result}`
export const dynamicDialog = args => html`<button type="button" @click=${event=>{
  const detail=document.createElement('p')
  detail.textContent=local(args,'The service is available.','سرویس در دسترس است.')
  event.currentTarget.nextElementSibling.showContent(detail,{
    title:local(args,'Service details','جزئیات سرویس'),closeLabel:local(args,'Close','بستن'),
  })
}}>${local(args,'Open details','نمایش جزئیات')}</button><wcp-dynamic-dialog></wcp-dynamic-dialog>`
