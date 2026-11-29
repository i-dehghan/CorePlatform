const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(ul) { padding-inline-start: 1.25rem; margin-block: .5rem }
    :host([horizontal]) ::slotted(ul) { display: flex; flex-wrap: wrap; gap: .5rem 1.25rem }
  </style>
  <slot></slot>
`

export class Menu extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-menu', Menu)
