const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    :host([hidden]) { display: none }
    div {
      display: grid;
      gap: var(--wcp-space, 1rem);
      min-inline-size: 0;
      padding: var(--wcp-space, 1rem);
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-surface, #fff);
      color: var(--wcp-text, #182436);
      overflow-wrap: anywhere;
    }
    :host([compact]) div {
      gap: calc(var(--wcp-space, 1rem) / 2);
      padding: calc(var(--wcp-space, 1rem) / 2);
    }
    ::slotted(*) { margin-block: 0 }
  </style>
  <div part="container">
    <slot name="heading"></slot>
    <slot></slot>
    <slot name="actions"></slot>
  </div>
`

export class Card extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-card', Card)
