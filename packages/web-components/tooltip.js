const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: inline-block; position: relative }
    :host([hidden]) { display: none }
    ::slotted([slot="tip"]) {
      position: absolute; inset-block-start: 100%; inset-inline-start: 0; z-index: 2;
      inline-size: max-content; max-inline-size: 15rem; padding: .375rem .5rem;
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-text, #182436); color: var(--wcp-surface, #fff);
      visibility: hidden;
    }
    :host(:not([dismissed]):is(:hover, :focus-within)) ::slotted([slot="tip"]) { visibility: visible }
  </style>
  <slot></slot><slot name="tip"></slot>
`

export class Tooltip extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
    this.addEventListener('keydown', event => {
      if (event.key === 'Escape' && !this.hasAttribute('dismissed')) {
        event.stopPropagation()
        this.setAttribute('dismissed', '')
      }
    })
    this.addEventListener('focusin', () => this.removeAttribute('dismissed'))
    this.addEventListener('pointerenter', () => this.removeAttribute('dismissed'))
  }
}
customElements.define('wcp-tooltip', Tooltip)
