import { Button } from './button.js'

export class ToggleButton extends Button {
  constructor() {
    super()
    this.addEventListener('click', event => {
      const button = event.target.closest('button')
      if (!button || button.parentElement !== this || button.disabled || event.defaultPrevented) return
      this.pressed = !this.pressed
      this.dispatchEvent(new CustomEvent('wcp-pressed-change', {
        bubbles: true, composed: true, detail: { pressed: this.pressed },
      }))
    })
  }

  get pressed() { return this.querySelector('button')?.getAttribute('aria-pressed') === 'true' }
  set pressed(value) { this.querySelector('button')?.setAttribute('aria-pressed', String(Boolean(value))) }
}
customElements.define('wcp-toggle-button', ToggleButton)
