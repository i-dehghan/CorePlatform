const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: flex; align-items: center; gap: .625rem; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(input) { margin: 0; accent-color: var(--wcp-info-text, #173f73) }
    ::slotted(input:focus-visible) { outline: 2px solid currentColor; outline-offset: 3px }
    ::slotted(label) { padding-block: .375rem; overflow-wrap: anywhere }
  </style>
  <slot></slot>
  <slot name="label"></slot>
`

export class RadioButton extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-radio-button', RadioButton)
