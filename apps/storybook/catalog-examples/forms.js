import { html, local, output, textField } from './helpers.js'
import '../../../packages/web-components/catalog-forms.js'

const input = id => html`<input id=${id} name="value" type="text">`
export const floatLabel = (args, { id }) => html`<wcp-float-label>${textField(args,id,input(id))}</wcp-float-label>`
export const iftaLabel = (args, { id }) => html`<wcp-ifta-label>${textField(args,id,input(id))}</wcp-ifta-label>`
export const iconField = args => html`<wcp-icon-field>
  <span slot="start" aria-hidden="true">⌕</span><input type="search" aria-label=${local(args,'Search','جست‌وجو')}>
</wcp-icon-field>`
export const inputGroup = args => html`<wcp-input-group>
  <span slot="start" aria-hidden="true">https://</span><input aria-label=${local(args,'Address','نشانی')}>
  <span slot="end">.example</span>
</wcp-input-group>`
export const labelExample = (args, { id }) => html`<wcp-label required><label for=${id}>${local(args,'Email','ایمیل')}</label></wcp-label><input id=${id} type="email" required>`
export const inputMask = (args, { id }) => html`<wcp-input-mask mask="###-###">${textField(args,id,html`<input id=${id} inputmode="numeric" placeholder="123-456">`)}</wcp-input-mask>`
export const keyFilter = (args, { id }) => html`<wcp-key-filter mode="digits">${textField(args,id,html`<input id=${id} inputmode="numeric">`, 'Digits only','فقط رقم')}</wcp-key-filter>`
export const inputTags = (args, { id }) => html`<wcp-input-tags @wcp-tags-change=${event=>output(event,event.detail.values.join(', '))}>
  ${textField(args,id,input(id),'Enter a tag and press Enter','برچسب را بنویسید و Enter بزنید')}
</wcp-input-tags><output></output>`
export const listbox = args => html`<wcp-listbox><select size="3" aria-label=${local(args,'Role','نقش')}>
  <option value="reader">${local(args,'Reader','خواننده')}</option>
  <option value="editor">${local(args,'Editor','ویرایشگر')}</option>
  <option value="owner">${local(args,'Owner','مالک')}</option>
</select></wcp-listbox>`
export const selectButton = (args, { id }) => html`<fieldset><legend>${local(args,'View','نما')}</legend><wcp-select-button>
  <label><input type="radio" name=${id} value="list" checked> ${local(args,'List','فهرست')}</label>
  <label><input type="radio" name=${id} value="grid"> ${local(args,'Grid','شبکه')}</label>
</wcp-select-button></fieldset>`
export const knob = args => html`<wcp-knob min="0" max="100" step="5" value="40">${local(args,'Volume','صدا')}</wcp-knob>`
export const rating = args => html`<wcp-rating max="5" value="2">${local(args,'Score','امتیاز')}</wcp-rating>`
export const cascadeSelect = args => html`<wcp-cascade-select>
  <select aria-label=${local(args,'Group','گروه')}>
    <option value="north">${local(args,'North','شمال')}</option><option value="south">${local(args,'South','جنوب')}</option>
  </select>
  <select aria-label=${local(args,'Branch','شعبه')}>
    <option value="a" data-parent="north">${local(args,'North A','شمال الف')}</option>
    <option value="b" data-parent="south">${local(args,'South B','جنوب ب')}</option>
  </select>
</wcp-cascade-select>`
export const treeSelect = (args, { id }) => html`<wcp-tree-select @wcp-value-change=${event=>output(event,event.detail.value)}>
  <span slot="label">${local(args,'Choose a team','انتخاب تیم')}</span>
  <ul><li><details open><summary>${local(args,'Engineering','مهندسی')}</summary><ul><li>
    <label><input type="radio" name=${id} value="platform"> ${local(args,'Platform','پلتفرم')}</label>
  </li></ul></details></li></ul>
</wcp-tree-select><output></output>`
