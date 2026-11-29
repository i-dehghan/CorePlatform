import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/toggle-button.js'

export default {
  title: 'Forms/Toggle Button', component: 'wcp-toggle-button', tags: ['autodocs'],
  args: { ...options, pressed: false, disabled: false },
  parameters: { docs: { description: { component: 'Slot a native button with an unchanged label and initial aria-pressed. The pressed property mirrors the native ARIA state. wcp-pressed-change reports user changes.' } } },
  render: args => frame(args, html`
    <wcp-toggle-button @wcp-pressed-change=${event => { event.target.nextElementSibling.textContent = String(event.detail.pressed) }}>
      <button type="button" aria-pressed=${String(args.pressed)} ?disabled=${args.disabled}>${local(args, 'Pin', 'سنجاق')}</button>
    </wcp-toggle-button><output></output>
  `),
}
export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persian }
