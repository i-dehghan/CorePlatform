const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    details {
      padding: .75rem; border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem); background: var(--wcp-surface, #fff);
    }
    summary { cursor: pointer; font-weight: 600 }
    div { margin-block-start: .75rem }
  </style>
  <details part="sidebar" open>
    <summary part="heading"><slot name="heading">Navigation</slot></summary>
    <div part="content"><slot></slot></div>
  </details>
`

export class Sidebar extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  get open() { return this.shadowRoot.querySelector('details').open }
  set open(value) { this.shadowRoot.querySelector('details').open = value }
}
customElements.define('wcp-sidebar', Sidebar)
