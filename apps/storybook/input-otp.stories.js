import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/input-otp.js'

export default {
  title: 'Forms/InputOtp', component: 'wcp-input-otp', tags: ['autodocs'],
  args: { ...defaultFieldArgs, digits: 6 },
  parameters: { docs: { description: { component: 'Use a native text input with inputmode="numeric", autocomplete="one-time-code" and a pattern that matches the required code length. A single field supports paste and compatible autofill.' } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-input-otp>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'کد یک‌بارمصرف' : 'One-time code'}</label>
      <input id=${id} name="value" dir="ltr" type="text" inputmode="numeric" autocomplete="one-time-code"
        maxlength=${args.digits} pattern=${'[0-9]{' + args.digits + '}'} required ?disabled=${args.disabled}>
    </wcp-input-otp>
  `),
}
export const Default = {}
export const FourDigits = { args: { digits: 4 } }
export const PersianDark = { args: persianDarkArgs }
