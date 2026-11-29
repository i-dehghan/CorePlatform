const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(fieldset) {
      min-inline-size: 0;
      padding: .75rem;
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      overflow-wrap: anywhere;
    }
  </style>
  <slot></slot>
`

export class Fieldset extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-fieldset', Fieldset)
