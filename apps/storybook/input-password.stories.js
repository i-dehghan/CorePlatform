import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/input-password.js'

export default {
  title: 'Forms/InputPassword', component: 'wcp-input-password', tags: ['autodocs'],
  args: { ...options, disabled: false },
  parameters: { docs: { description: { component: 'Slot a native password input and an associated label. The button toggles visibility without copying the value or changing native form behavior.' } } },
  render: (args, { id }) => frame(args, html`
    <wcp-input-password lang=${args.lang}>
      <label slot="label" for=${id}>${local(args, 'Password', 'گذرواژه')}</label>
      <input id=${id} type="password" name="password" autocomplete="current-password" ?disabled=${args.disabled}>
    </wcp-input-password>
  `),
}
export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persian }
