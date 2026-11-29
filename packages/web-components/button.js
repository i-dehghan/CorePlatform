const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: inline-block; max-inline-size: 100% }
    :host([hidden]) { display: none }
    ::slotted(button) {
      max-inline-size: 100%;
      min-block-size: 2.75rem;
      padding: .5rem .875rem;
      border: 1px solid currentColor;
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-info-text, #173f73);
      color: var(--wcp-info-surface, #e8f1ff);
      font: inherit;
      overflow-wrap: anywhere;
      cursor: pointer;
    }
    :host([variant="secondary"]) ::slotted(button) {
      background: var(--wcp-surface, #fff);
      color: var(--wcp-text, #182436);
    }
    ::slotted(button:disabled) { opacity: .6; cursor: default }
    ::slotted(button:focus-visible) { outline: 2px solid var(--wcp-text, #182436); outline-offset: 2px }
  </style>
  <slot></slot>
`

export class Button extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-button', Button)
