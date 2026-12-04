const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    :host([hidden]) { display: none }
    span {
      display: block; inline-size: var(--wcp-skeleton-width, 100%);
      block-size: var(--wcp-skeleton-height, 1rem); border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-info-surface, #e8f1ff); animation: pulse 1.4s ease-in-out infinite alternate;
    }
    :host([shape="circle"]) span { aspect-ratio: 1; inline-size: var(--wcp-skeleton-height, 1rem); border-radius: 50% }
    @keyframes pulse { to { opacity: .55 } }
    @media (prefers-reduced-motion: reduce) { span { animation: none } }
  </style>
  <span part="shape" aria-hidden="true"></span>
`

export class Skeleton extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-skeleton', Skeleton)
