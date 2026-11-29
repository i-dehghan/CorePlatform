const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: inline-grid; vertical-align: middle; color: var(--wcp-info-text, #173f73) }
    :host([hidden]) { display: none }
    div {
      display: grid; place-items: center; overflow: hidden; border-radius: 50%;
      inline-size: var(--wcp-avatar-size, 2.75rem); block-size: var(--wcp-avatar-size, 2.75rem);
      background: var(--wcp-info-surface, #e8f1ff); font-weight: 650;
    }
    ::slotted(img) { inline-size: 100%; block-size: 100%; object-fit: cover }
    :host([shape="square"]) div { border-radius: var(--wcp-radius, .5rem) }
  </style>
  <div part="avatar"><slot></slot></div>
`

export class Avatar extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}
customElements.define('wcp-avatar', Avatar)
