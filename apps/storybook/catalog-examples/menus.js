import { html, local, output } from './helpers.js'
import '../../../packages/web-components/catalog-menus.js'

const routes = args => html`<ul>
  <li><a href="#overview" style="color:inherit">${local(args,'Overview','نمای کلی')}</a></li>
  <li><a href="#settings" style="color:inherit">${local(args,'Settings','تنظیمات')}</a></li>
</ul>`
export const menubar = args => html`<nav aria-label=${local(args,'Workspace','فضای کاری')}><wcp-menubar>${routes(args)}</wcp-menubar></nav>`
export const dock = args => html`<nav aria-label=${local(args,'Quick links','پیوندهای سریع')}><wcp-dock>${routes(args)}</wcp-dock></nav>`
export const megaMenu = args => html`<wcp-mega-menu>
  <button type="button" slot="trigger">${local(args,'Browse workspace','مرور فضای کاری')}</button>
  <section><h2>${local(args,'Workspace','فضای کاری')}</h2>${routes(args)}</section>
  <section><h2>${local(args,'Support','پشتیبانی')}</h2><a href="#help" style="color:inherit">${local(args,'Help','راهنما')}</a></section>
</wcp-mega-menu>`
export const tieredMenu = args => html`<nav aria-label=${local(args,'Admin','مدیریت')}><wcp-tiered-menu><ul>
  <li><details><summary>${local(args,'Workspace','فضای کاری')}</summary>${routes(args)}</details></li>
</ul></wcp-tiered-menu></nav>`
export const commandMenu = args => html`<wcp-command-menu @wcp-command=${event=>output(event,event.detail.command)}>
  <button type="button" data-command="settings">${local(args,'Open settings','بازکردن تنظیمات')}</button>
  <button type="button" data-command="export">${local(args,'Export CSV','خروجی CSV')}</button>
</wcp-command-menu><output></output>`
