import { NativeField } from './native-field.js'

export class InputPassword extends NativeField {
  static observedAttributes = ['lang']
  #button
  #observer = new MutationObserver(() => this.#update())

  constructor() {
    super()
    this.#button = document.createElement('button')
    this.#button.type = 'button'
    this.#button.setAttribute('part', 'visibility')
    this.#button.addEventListener('click', () => {
      const input = this.querySelector('input')
      if (!input || input.disabled) return
      input.type = input.type === 'password' ? 'text' : 'password'
      this.#update()
    })
    this.shadowRoot.append(this.#button)
    this.shadowRoot.querySelector('slot:not([name])').addEventListener('slotchange', () => this.#update())
    this.#update()
  }

  connectedCallback() {
    this.#observer.observe(this, { subtree: true, attributes: true, attributeFilter: ['disabled', 'type'] })
    this.#update()
  }

  disconnectedCallback() { this.#observer.disconnect() }

  attributeChangedCallback() { this.#update() }

  #update() {
    const input = this.querySelector('input')
    const visible = input?.type === 'text'
    const persian = this.lang.startsWith('fa')
    this.#button.hidden = !input
    this.#button.disabled = input?.disabled ?? false
    this.#button.textContent = visible ? (persian ? 'پنهان کردن' : 'Hide') : (persian ? 'نمایش' : 'Show')
    this.#button.setAttribute('aria-pressed', String(visible))
  }
}
customElements.define('wcp-input-password', InputPassword)
