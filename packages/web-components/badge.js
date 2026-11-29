const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: inline-block; max-inline-size: 100% }
    :host([hidden]) { display: none }
    span {
      display: block;
      padding: .2em .65em;
      border-radius: 1em;
      background: var(--badge-surface, var(--wcp-info-surface, #e8f1ff));
      color: var(--badge-text, var(--wcp-info-text, #173f73));
      font: 600 .875em/1.4 system-ui, sans-serif;
      overflow-wrap: anywhere;
    }
    :host([variant="success"]) span {
      --badge-surface: var(--wcp-success-surface, #e3f6eb);
      --badge-text: var(--wcp-success-text, #155136);
    }
    :host([variant="warning"]) span {
      --badge-surface: var(--wcp-warning-surface, #fff1cd);
      --badge-text: var(--wcp-warning-text, #614100);
    }
    :host([variant="danger"]) span {
      --badge-surface: var(--wcp-danger-surface, #fce8e8);
      --badge-text: var(--wcp-danger-text, #792626);
    }
  </style>
  <span part="label"><slot></slot></span>
`

export class Badge extends HTMLElement {
  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }
}

customElements.define('wcp-badge', Badge)
