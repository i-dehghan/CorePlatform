const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: flex; align-items: center; gap: .625rem; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted(input) {
      appearance: none;
      inline-size: 2.75rem;
      block-size: 1.5rem;
      flex: 0 0 auto;
      margin: 0;
      padding: .125rem;
      border: 1px solid var(--wcp-border, #758196);
      border-radius: 1rem;
      background: radial-gradient(circle at .7rem center, var(--wcp-text, #182436) .42rem, transparent .46rem)
        var(--wcp-surface, #fff);
    }
    ::slotted(input:checked) {
      background: radial-gradient(circle at calc(100% - .7rem) center, var(--wcp-info-surface, #e8f1ff) .42rem, transparent .46rem)
        var(--wcp-info-text, #173f73);
    }
    :host(:dir(rtl)) ::slotted(input) { transform: scaleX(-1) }
    ::slotted(input:focus-visible) { outline: 2px solid currentColor; outline-offset: 3px }
    ::slotted(input:disabled) { opacity: .6 }
    ::slotted(label) { padding-block: .375rem; overflow-wrap: anywhere }
    @media (forced-colors: active) {
      ::slotted(input) { appearance: auto; inline-size: 1.125rem; block-size: 1.125rem }
    }
  </style>
  <slot></slot>
  <slot name="label"></slot>
`

export class ToggleSwitch extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-toggle-switch', ToggleSwitch)
