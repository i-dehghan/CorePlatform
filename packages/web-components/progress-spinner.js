const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: inline-flex; align-items: center; gap: .5rem; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    span {
      display: inline-block; inline-size: 1.25rem; block-size: 1.25rem;
      border: .2rem solid var(--wcp-border, #758196); border-inline-end-color: transparent;
      border-radius: 50%; animation: spin .9s linear infinite;
    }
    @keyframes spin { to { transform: rotate(360deg) } }
    @media (prefers-reduced-motion: reduce) { span { animation: none } }
  </style>
  <span part="spinner" aria-hidden="true"></span><div role="status"><slot>Loading…</slot></div>
`

export class ProgressSpinner extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-progress-spinner', ProgressSpinner)
