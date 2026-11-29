const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host([hidden]) { display: none }
    div {
      display: flex; flex-wrap: wrap; align-items: center; gap: .75rem;
      padding: .75rem; border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-surface, #fff); color: var(--wcp-text, #182436);
    }
    ::slotted([slot="end"]) { margin-inline-start: auto }
  </style>
  <div part="container"><slot></slot><slot name="end"></slot></div>
`

export class Toolbar extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-toolbar', Toolbar)
