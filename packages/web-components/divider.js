const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    :host([hidden]) { display: none }
    hr {
      border: 0;
      border-block-start: 1px solid var(--wcp-border, #758196);
      margin-block: var(--wcp-space, 1rem);
    }
    :host([variant="dashed"]) hr { border-block-start-style: dashed }
  </style>
  <hr part="line">
`

export class Divider extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-divider', Divider)
