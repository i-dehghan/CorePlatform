import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/button.js'

export default {
  title: 'Forms/Button',
  component: 'wcp-button',
  tags: ['autodocs'],
  args: { label: 'Save', variant: 'primary', disabled: false, dir: 'ltr', lang: 'en', theme: 'light' },
  argTypes: {
    variant: { control: 'select', options: ['primary', 'secondary'] },
    theme: { control: 'select', options: ['light', 'dark'] },
  },
  parameters: { docs: { description: { component:
    'Place a native button in the default slot. Use native attributes such as type, disabled and name and listen for the native click or form submit event. Select primary or secondary with variant and customize the surface and text tokens.',
  } } },
  render: ({ label, variant, disabled, dir, lang, theme }) => html`
    <form dir=${dir} lang=${lang} data-theme=${theme} style="background: var(--wcp-surface); color: var(--wcp-text); padding: .75rem" @submit=${event => {
      event.preventDefault()
      event.currentTarget.querySelector('output').textContent = lang === 'fa' ? 'ارسال شد' : 'Submitted'
    }}>
      <wcp-button variant=${variant}><button type="submit" ?disabled=${disabled}>${label}</button></wcp-button>
      <output></output>
    </form>
  `,
}

export const Primary = {}
export const Secondary = { args: { variant: 'secondary' } }
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: { label: 'ذخیره', dir: 'rtl', lang: 'fa', theme: 'dark' } }
