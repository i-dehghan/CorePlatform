const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(ol) {
      display: flex;
      flex-wrap: wrap;
      gap: .5rem 1.25rem;
      padding-inline-start: 1.5rem;
      margin-block: 0;
    }
  </style>
  <slot></slot>
`

export class Breadcrumb extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-breadcrumb', Breadcrumb)
