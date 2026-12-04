import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/text-field.js'

export default {
  title: 'Forms/Text Field',
  component: 'wcp-text-field',
  tags: ['autodocs'],
  args: {
    label: 'Email address', hint: 'Enter your work email.', required: true,
    disabled: false, invalid: false, dir: 'ltr', lang: 'en', theme: 'light',
  },
  argTypes: { theme: { control: 'select', options: ['light', 'dark'] } },
  parameters: { docs: { description: { component:
    'Place a native input in the default slot. Connect a label in the label slot with matching for and id attributes. Optionally place a hint in the hint slot and reference its ID with aria-describedby. Native validation, keyboard events, and FormData work because the controls stay in the form. Use unique IDs for every field.',
  } } },
  render: ({ label, hint, required, disabled, invalid, dir, lang, theme }, { id }) => html`
    <form dir=${dir} lang=${lang} data-theme=${theme} style="max-inline-size: 26rem; background: var(--wcp-surface); padding: .75rem"
      @submit=${event => {
        event.preventDefault()
        event.currentTarget.querySelector('output').textContent = new FormData(event.currentTarget).get('email')
      }}>
      <wcp-text-field>
        <label slot="label" for=${id + '-email'}>${label}</label>
        <input id=${id + '-email'} name="email" type="email" dir="ltr" ?required=${required}
          ?disabled=${disabled} aria-invalid=${String(invalid)} aria-describedby=${id + '-hint'}>
        <span slot="hint" id=${id + '-hint'}>${hint}</span>
      </wcp-text-field>
      <button type="submit">${lang === 'fa' ? 'اعتبارسنجی' : 'Validate'}</button>
      <output></output>
    </form>
  `,
}

export const Required = {}
export const Disabled = { args: { disabled: true } }
export const Invalid = { args: { invalid: true, hint: 'Enter a valid email address.' } }
export const PersianDark = {
  args: { label: 'نشانی ایمیل', hint: 'ایمیل کاری را وارد کنید.', dir: 'rtl', lang: 'fa', theme: 'dark' },
}
