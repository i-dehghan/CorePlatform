import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/accordion.js'

export default {
  title: 'Data/Accordion',
  component: 'wcp-accordion',
  tags: ['autodocs'],
  args: {
    summary: 'Tenant access', content: 'Members can view their own Tenant membership.',
    open: false, dir: 'ltr', lang: 'en', theme: 'light',
  },
  argTypes: { theme: { control: 'select', options: ['light', 'dark'] } },
  parameters: { docs: { description: { component:
    'Put the label in the summary slot and content in the default slot. Set open as an attribute or property. The native summary supports Enter and Space. A user toggle dispatches wcp-toggle with detail.open. Customize the container, summary or content CSS parts.',
  } } },
  render: ({ summary, content, open, dir, lang, theme }) => html`
    <div dir=${dir} lang=${lang} data-theme=${theme} style="max-inline-size: 28rem">
      <wcp-accordion ?open=${open}>
        <span slot="summary">${summary}</span>
        <span>${content}</span>
      </wcp-accordion>
    </div>
  `,
}

export const Collapsed = {}
export const Expanded = { args: { open: true } }
export const PersianDark = {
  args: {
    summary: 'دسترسی Tenant', content: 'اعضا می‌توانند عضویت خود را ببینند.',
    open: true, dir: 'rtl', lang: 'fa', theme: 'dark',
  },
}
