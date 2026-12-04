import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/select.js'

export default {
  title: 'Forms/Select',
  component: 'wcp-select',
  tags: ['autodocs'],
  args: { disabled: false, theme: 'light', lang: 'en', dir: 'ltr' },
  argTypes: { theme: { control: 'select', options: ['light', 'dark'] } },
  parameters: { docs: { description: { component:
    'Use a native select with options in the default slot. Place a matching label in the label slot and optionally place help text in the hint slot. The native select retains name, required, disabled, change events and keyboard support.',
  } } },
  render: ({ disabled, theme, lang, dir }, { id }) => {
    const persian = lang === 'fa'
    return html`
      <form dir=${dir} lang=${lang} data-theme=${theme}
        style="background:var(--wcp-surface);color:var(--wcp-text);padding:1rem;max-inline-size:24rem"
        @submit=${event => {
          event.preventDefault()
          event.currentTarget.querySelector('output').textContent = new FormData(event.currentTarget).get('role') ?? ''
        }}>
        <wcp-select>
          <label slot="label" for=${id + '-role'}>${persian ? 'نقش' : 'Role'}</label>
          <select id=${id + '-role'} name="role" required ?disabled=${disabled}>
            <option value="">${persian ? 'انتخاب کنید' : 'Choose a role'}</option>
            <option value="member">${persian ? 'عضو' : 'Member'}</option>
            <option value="admin">${persian ? 'مدیر' : 'Administrator'}</option>
          </select>
        </wcp-select>
        <button type="submit">${persian ? 'ارسال' : 'Submit'}</button>
        <output></output>
      </form>
    `
  },
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: { lang: 'fa', dir: 'rtl', theme: 'dark' } }
