import { NativeField } from './native-field.js'

export class InputOtp extends NativeField {
  constructor() {
    super()
    const style = document.createElement('style')
    style.textContent = '::slotted(input) { letter-spacing: .45em; font-family: monospace }'
    this.shadowRoot.append(style)
  }
}
customElements.define('wcp-input-otp', InputOtp)
