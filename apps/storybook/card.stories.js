import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/card.js'

export default {
  title: 'Data/Card',
  component: 'wcp-card',
  tags: ['autodocs'],
  args: {
    compact: false, heading: 'Tenant overview', content: 'View active memberships.',
    action: 'Review memberships', theme: 'light', direction: 'ltr', language: 'en',
  },
  argTypes: {
    theme: { control: 'select', options: ['light', 'dark'] },
    direction: { control: 'select', options: ['ltr', 'rtl'] },
  },
  parameters: { docs: { description: { component:
    'Import packages/web-components/card.js and use <wcp-card> in HTML or a framework template. Pass a native heading in the heading slot, content in the default slot, and controls in the actions slot. The compact attribute reduces spacing. Customize the container CSS part or the surface, border, spacing and radius tokens. Slotted controls keep their native keyboard behavior.',
  } } },
  render: ({ compact, heading, content, action, theme, direction, language }) => html`
    <div data-theme=${theme} dir=${direction} lang=${language} style="max-inline-size: 32rem">
      <wcp-card ?compact=${compact}>
        <h2 slot="heading">${heading}</h2>
        <p>${content}</p>
        <button type="button" slot="actions" @click=${event => event.currentTarget.hidden = true}>${action}</button>
      </wcp-card>
    </div>
  `,
}

export const Default = {}
export const Compact = { args: { compact: true } }
export const PersianDark = {
  args: {
    heading: 'نمای کلی Tenant', content: 'عضویت‌های فعال را بررسی کنید.',
    action: 'بررسی عضویت‌ها', theme: 'dark', direction: 'rtl', language: 'fa',
  },
}
