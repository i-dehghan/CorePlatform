const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    article {
      position: fixed; z-index: 10; inset-block-end: 1rem; inset-inline-end: 1rem;
      max-inline-size: min(24rem, calc(100vw - 2rem));
      padding: .75rem 1rem; background: var(--wcp-info-surface, #e8f1ff);
      color: var(--wcp-info-text, #173f73); border: 1px solid currentColor;
      border-radius: var(--wcp-radius, .5rem);
    }
    article:has(p:empty) { display: none }
    p { margin-block: 0 .5rem; overflow-wrap: anywhere }
    [role="status"] {
      position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%);
    }
  </style>
  <span role="status"></span>
  <article part="toast"><p aria-hidden="true"></p><button type="button" part="dismiss">Dismiss</button></article>
`

export class Toast extends HTMLElement {
  static observedAttributes = ['lang']
  #trigger

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    root.append(template.content.cloneNode(true))
    root.querySelector('button').addEventListener('click', () => this.dismiss())
  }

  attributeChangedCallback() {
    this.shadowRoot.querySelector('button').textContent = this.lang.startsWith('fa') ? 'بستن' : 'Dismiss'
  }

  show(message) {
    this.#trigger = this.getRootNode().activeElement
    const text = String(message ?? '')
    this.shadowRoot.querySelector('p').textContent = text
    this.shadowRoot.querySelector('[role="status"]').textContent = text
  }

  dismiss() {
    const hasFocus = Boolean(this.shadowRoot.activeElement)
    this.shadowRoot.querySelector('p').textContent = ''
    this.shadowRoot.querySelector('[role="status"]').textContent = ''
    if (hasFocus) this.#trigger?.focus()
    this.#trigger = undefined
    this.dispatchEvent(new CustomEvent('wcp-dismiss', { bubbles: true, composed: true }))
  }
}
customElements.define('wcp-toast', Toast)
