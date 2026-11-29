import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/multi-select.js'

export default {
  title: 'Forms/MultiSelect', component: 'wcp-multi-select', tags: ['autodocs'],
  args: { ...options, disabled: false },
  parameters: { docs: { description: { component: 'Slot a native select with multiple and its label. Use selectedOptions to inspect selection and FormData.getAll(name) to read all values.' } } },
  render: (args, { id }) => frame(args, html`
    <form @submit=${event => {
      event.preventDefault()
      const form = event.currentTarget
      form.querySelector('output').textContent = new FormData(form).getAll('roles').join(', ')
    }}>
      <wcp-multi-select>
        <label slot="label" for=${id}>${local(args, 'Roles', 'نقش‌ها')}</label>
        <select id=${id} name="roles" multiple size="3" ?disabled=${args.disabled}>
          <option value="reader">${local(args, 'Reader', 'خواننده')}</option>
          <option value="editor">${local(args, 'Editor', 'ویرایشگر')}</option>
          <option value="owner">${local(args, 'Owner', 'مالک')}</option>
        </select>
      </wcp-multi-select>
      <button type="submit">${local(args, 'Apply', 'اعمال')}</button>
      <output></output>
    </form>
  `),
}
export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persian }
