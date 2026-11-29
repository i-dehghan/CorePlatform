const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: grid; gap: .375rem; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(label) { font-weight: 600 }
    ::slotted(input) {
      box-sizing: border-box;
      inline-size: 100%;
      min-inline-size: 0;
      min-block-size: 2.75rem;
      padding: .5rem .75rem;
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-surface, #fff);
      color: inherit;
      font: inherit;
    }
    ::slotted(input:focus-visible) { outline: 2px solid currentColor; outline-offset: 2px }
    ::slotted(input[aria-invalid="true"]) { border-color: var(--wcp-danger-text, #792626) }
    ::slotted([slot="hint"]) { font-size: .875em; overflow-wrap: anywhere }
  </style>
  <slot name="label"></slot>
  <slot></slot>
  <slot name="hint"></slot>
`

export class TextField extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-text-field', TextField)
