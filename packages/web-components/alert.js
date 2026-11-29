const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    :host([hidden]) { display: none }
    div {
      display: flex;
      align-items: start;
      gap: .75rem;
      padding: var(--wcp-space, 1rem);
      border-radius: var(--wcp-radius, .5rem);
      border-inline-start: .25rem solid currentColor;
      background: var(--alert-surface, var(--wcp-info-surface, #e8f1ff));
      color: var(--alert-text, var(--wcp-info-text, #173f73));
      overflow-wrap: anywhere;
    }
    :host([variant="warning"]) div {
      --alert-surface: var(--wcp-warning-surface, #fff1cd);
      --alert-text: var(--wcp-warning-text, #614100);
    }
    :host([variant="danger"]) div {
      --alert-surface: var(--wcp-danger-surface, #fce8e8);
      --alert-text: var(--wcp-danger-text, #792626);
    }
    span { flex: 1; min-inline-size: 0 }
    button { font: inherit; color: inherit; background: transparent; border: 1px solid;
      border-radius: .25rem; min-block-size: 2rem; cursor: pointer }
    button:focus-visible { outline: 2px solid; outline-offset: 2px }
  </style>
  <div part="container">
    <span part="message"><slot></slot></span>
    <button part="dismiss" type="button" hidden></button>
  </div>
`

export class Alert extends HTMLElement {
  static observedAttributes = ['dismiss-label', 'dismissible']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
    this.button = this.shadowRoot.querySelector('button')
    this.button.textContent = 'Dismiss'
    this.button.addEventListener('click', () => {
      const accepted = this.dispatchEvent(new CustomEvent('wcp-dismiss', {
        bubbles: true, composed: true, cancelable: true,
      }))
      if (accepted) this.hidden = true
    })
  }

  attributeChangedCallback() {
    this.button.hidden = !this.hasAttribute('dismissible')
    this.button.textContent = this.getAttribute('dismiss-label') || 'Dismiss'
  }
}

customElements.define('wcp-alert', Alert)
