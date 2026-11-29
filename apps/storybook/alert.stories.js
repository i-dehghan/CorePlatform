import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/alert.js'

export default {
  title: 'Feedback/Alert',
  component: 'wcp-alert',
  tags: ['autodocs'],
  args: {
    variant: 'info', message: 'Your changes have been saved.', dismissible: false,
    dismissLabel: 'Dismiss', theme: 'light', direction: 'ltr', language: 'en',
  },
  argTypes: {
    variant: { control: 'select', options: ['info', 'warning', 'danger'] },
    theme: { control: 'select', options: ['light', 'dark'] },
    direction: { control: 'select', options: ['ltr', 'rtl'] },
  },
  parameters: { docs: { description: { component:
    'Import packages/web-components/alert.js and use <wcp-alert> in HTML or a framework template. Provide message text in the default slot. The dismissible attribute enables a native button labeled by dismiss-label. Listen for the bubbling, cancelable wcp-dismiss DOM event to manage focus or cancel dismissal. The hidden property can show the alert again. Style container, message or dismiss CSS parts, or use semantic color tokens. For asynchronously inserted urgent messages, use a dedicated live region in the caller.',
  } } },
  render: ({ variant, message, dismissible, dismissLabel, theme, direction, language }) => html`
    <div data-theme=${theme} dir=${direction} lang=${language} style="max-inline-size: 36rem">
      <wcp-alert variant=${variant} ?dismissible=${dismissible} dismiss-label=${dismissLabel}>${message}</wcp-alert>
    </div>
  `,
}

export const Info = {}
export const Warning = { args: { variant: 'warning', message: 'Your session expires soon.' } }
export const Dismissible = { args: { dismissible: true } }
export const PersianDark = {
  args: {
    variant: 'danger', message: 'دسترسی به این Tenant مجاز نیست.', dismissible: true,
    dismissLabel: 'بستن', theme: 'dark', direction: 'rtl', language: 'fa',
  },
}
