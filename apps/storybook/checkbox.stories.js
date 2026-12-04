import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/checkbox.js'

export default {
  title: 'Forms/Checkbox',
  component: 'wcp-checkbox',
  tags: ['autodocs'],
  args: { checked: false, disabled: false, theme: 'light', lang: 'en', dir: 'ltr' },
  argTypes: { theme: { control: 'select', options: ['light', 'dark'] } },
  parameters: { docs: { description: { component:
    'Place a native checkbox in the default slot and a matching label in the label slot. An optional hint can be referenced with aria-describedby. Checkboxes submit a value only when checked. Space toggles the focused control.',
  } } },
  render: ({ checked, disabled, theme, lang, dir }, { id }) => {
    const persian = lang === 'fa'
    return html`
      <form dir=${dir} lang=${lang} data-theme=${theme}
        style="background:var(--wcp-surface);color:var(--wcp-text);padding:1rem;max-inline-size:24rem"
        @submit=${event => {
          event.preventDefault()
          event.currentTarget.querySelector('output').textContent = new FormData(event.currentTarget).get('enabled') ?? ''
        }}>
        <wcp-checkbox>
          <input id=${id + '-enabled'} name="enabled" type="checkbox" value="yes"
            .checked=${checked} ?disabled=${disabled}>
          <label slot="label" for=${id + '-enabled'}>${persian ? 'اعلان‌ها فعال باشند' : 'Enable notifications'}</label>
        </wcp-checkbox>
        <button type="submit">${persian ? 'ارسال' : 'Submit'}</button>
        <output></output>
      </form>
    `
  },
}

export const Default = {}
export const Checked = { args: { checked: true } }
export const Disabled = { args: { checked: true, disabled: true } }
export const PersianDark = { args: { checked: true, lang: 'fa', dir: 'rtl', theme: 'dark' } }
