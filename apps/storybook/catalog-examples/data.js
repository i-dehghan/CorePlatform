import { html, local, output } from './helpers.js'
import '../../../packages/web-components/catalog-data.js'

export const dataView = args => html`<wcp-data-view layout="list">
  <article>${local(args,'Research','پژوهش')}</article><article>${local(args,'Delivery','تحویل')}</article>
</wcp-data-view>`
export const orderList = args => html`<wcp-order-list @wcp-order-change=${event=>output(event,event.detail.values.join(', '))}>
  <select size="3" aria-label=${local(args,'Tasks','کارها')}>
    <option value="plan" selected>${local(args,'Plan','برنامه')}</option>
    <option value="build">${local(args,'Build','ساخت')}</option>
    <option value="review">${local(args,'Review','بازبینی')}</option>
  </select>
</wcp-order-list><output></output>`
export const pickList = args => html`<wcp-pick-list @wcp-selection-change=${event=>output(event,event.detail.values.join(', '))}>
  <select size="3" multiple slot="source" aria-label=${local(args,'Available','موجود')}>
    <option value="design">${local(args,'Design','طراحی')}</option><option value="qa">${local(args,'QA','آزمون')}</option>
  </select>
  <select size="3" multiple slot="target" aria-label=${local(args,'Assigned','تخصیص‌یافته')}></select>
</wcp-pick-list><output></output>`
export const orgChart = args => html`<wcp-org-chart><ul><li>${local(args,'Product organization','سازمان محصول')}<ul>
  <li>${local(args,'Engineering','مهندسی')}</li><li>${local(args,'Support','پشتیبانی')}</li>
</ul></li></ul></wcp-org-chart>`
export const timeline = args => html`<wcp-timeline><ol>
  <li><time datetime="2026-11-01">01</time> ${local(args,'Requested','درخواست شد')}</li>
  <li><time datetime="2026-11-06">06</time> ${local(args,'Shipped','منتشر شد')}</li>
</ol></wcp-timeline>`
export const tree = args => html`<wcp-tree @wcp-node-select=${event=>output(event,event.detail.value)}>
  <ul><li><details><summary>${local(args,'Workspace','فضای کاری')}</summary><ul>
    <li><button type="button" data-node="api">${local(args,'API service','سرویس API')}</button></li>
  </ul></details></li></ul>
</wcp-tree><output></output>`
export const treeTable = args => html`<wcp-tree-table>
  <table><caption>${local(args,'Services','سرویس‌ها')}</caption><thead><tr>
    <th scope="col">${local(args,'Name','نام')}</th><th scope="col">${local(args,'Count','تعداد')}</th>
  </tr></thead><tbody>
    <tr data-node="workspace"><th scope="row"><button type="button" data-branch aria-expanded="false">${local(args,'Workspace','فضای کاری')}</button></th><td>2</td></tr>
    <tr data-node="api" data-parent="workspace"><th scope="row">API</th><td>1</td></tr>
    <tr data-node="web" data-parent="workspace"><th scope="row">Web</th><td>1</td></tr>
  </tbody></table>
</wcp-tree-table>`
export const virtualScroller = args => html`<wcp-virtual-scroller row-height="32">${virtualRows(args)}</wcp-virtual-scroller>`
function virtualRows(args) {
  const template = document.createElement('template')
  for (let index = 1; index <= 200; index++) {
    const item = document.createElement('span')
    item.textContent = local(args, 'Record ', 'رکورد ') + index
    template.content.append(item)
  }
  return template
}
