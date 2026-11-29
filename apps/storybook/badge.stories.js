import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/badge.js'

export default {
  title: 'Data/Badge',
  component: 'wcp-badge',
  tags: ['autodocs'],
  args: { variant: 'info', label: 'In review', theme: 'light', direction: 'ltr', language: 'en' },
  argTypes: {
    variant: { control: 'select', options: ['info', 'success', 'warning', 'danger'] },
    theme: { control: 'select', options: ['light', 'dark'] },
    direction: { control: 'select', options: ['ltr', 'rtl'] },
  },
  parameters: { docs: { description: { component:
    'Import packages/web-components/badge.js and render <wcp-badge variant="success">Ready</wcp-badge> in HTML or a framework template. The default slot contains a text label. Style the label CSS part or the semantic color tokens. Badges are static text.',
  } } },
  render: ({ variant, label, theme, direction, language }) => html`
    <div data-theme=${theme} dir=${direction} lang=${language}>
      <wcp-badge variant=${variant}>${label}</wcp-badge>
    </div>
  `,
}

export const Info = {}
export const Success = { args: { variant: 'success', label: 'Active' } }
export const Warning = { args: { variant: 'warning', label: 'Expiring soon' } }
export const PersianDark = {
  args: { variant: 'danger', label: 'منقضی شده', theme: 'dark', direction: 'rtl', language: 'fa' },
}
