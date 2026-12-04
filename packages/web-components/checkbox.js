const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-items: center;
      column-gap: .625rem;
      color: var(--wcp-text, #182436);
    }
    :host([hidden]) { display: none }
    ::slotted(input) {
      inline-size: 1.125rem;
      block-size: 1.125rem;
      margin: 0;
      accent-color: var(--wcp-info-text, #173f73);
    }
    ::slotted(input:focus-visible) { outline: 2px solid currentColor; outline-offset: 3px }
    ::slotted(label) { padding-block: .375rem; overflow-wrap: anywhere }
    ::slotted([slot="hint"]) { grid-column: 2; font-size: .875em; overflow-wrap: anywhere }
  </style>
  <slot></slot>
  <slot name="label"></slot>
  <slot name="hint"></slot>
`

export class Checkbox extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-checkbox', Checkbox)
