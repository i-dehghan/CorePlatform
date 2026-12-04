import { html } from 'lit'
import { expect, waitFor } from 'storybook/test'
import '../../packages/design-tokens/status.css'
import '../../packages/web-components/service-status.js'

export default {
  title: 'Operations/Service Status',
  component: 'wcp-service-status',
  tags: ['autodocs'],
  args: {
    state: 'healthy', language: 'en', direction: 'ltr',
    theme: 'light', label: 'Core service', width: '32rem',
  },
  argTypes: {
    state: { control: 'select', options: ['loading', 'healthy', 'unavailable'] },
    language: { control: 'select', options: ['en', 'fa'] },
    direction: { control: 'select', options: ['ltr', 'rtl'] },
    theme: { control: 'select', options: ['light', 'dark'] },
  },
  parameters: {
    a11y: { test: 'error' },
    docs: {
      description: {
        component: 'Import the custom element module and use <wcp-service-status> in HTML. Set state as a DOM property or attribute and supply a label in the default slot. Customize the --wcp-status-* CSS variables or the container, label and status CSS parts. The status is announced through a live region. The component emits no custom events and has no keyboard actions.',
      },
    },
  },
  render: ({ state, language, direction, theme, label, width }) => html`
    <div data-theme=${theme} style=${'max-inline-size: ' + width}>
      <wcp-service-status state=${state} lang=${language} dir=${direction}>
        ${label}
      </wcp-service-status>
    </div>
  `,
}

export const Operational = {}
export const Loading = { args: { state: 'loading' } }
export const Unavailable = { args: { state: 'unavailable' } }
export const PersianDark = {
  args: { language: 'fa', direction: 'rtl', theme: 'dark', label: 'سرویس Core', width: '16rem' },
}
export const StateChange = {
  args: { state: 'loading' },
  play: async ({ canvasElement }) => {
    const element = canvasElement.querySelector('wcp-service-status')
    const status = element.shadowRoot.querySelector('[role="status"]')
    await expect(status).toHaveTextContent('Checking status…')
    element.state = 'unavailable'
    await waitFor(() => expect(status).toHaveTextContent('Unavailable'))
  },
}
