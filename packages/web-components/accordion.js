const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    :host([hidden]) { display: none }
    details {
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-surface, #fff);
      color: var(--wcp-text, #182436);
      overflow-wrap: anywhere;
    }
    summary { padding: .75rem 1rem; cursor: pointer; font-weight: 600 }
    summary:focus-visible { outline: 2px solid currentColor; outline-offset: -3px }
    div { padding: 0 1rem 1rem }
  </style>
  <details part="container">
    <summary part="summary"><slot name="summary"></slot></summary>
    <div part="content"><slot></slot></div>
  </details>
`

export class Accordion extends HTMLElement {
  static observedAttributes = ['open']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
    const details = this.shadowRoot.querySelector('details')
    details.addEventListener('toggle', () => {
      if (this.open === details.open) return
      this.open = details.open
      this.dispatchEvent(new CustomEvent('wcp-toggle', {
        bubbles: true, composed: true, detail: { open: details.open },
      }))
    })
  }

  get open() {
    return this.hasAttribute('open')
  }

  set open(value) {
    this.toggleAttribute('open', Boolean(value))
  }

  attributeChangedCallback() {
    this.shadowRoot.querySelector('details').open = this.open
  }
}

customElements.define('wcp-accordion', Accordion)
