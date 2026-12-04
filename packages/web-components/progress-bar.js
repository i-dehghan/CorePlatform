const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    progress {
      display: block;
      inline-size: 100%;
      block-size: 1rem;
      accent-color: var(--wcp-info-text, #173f73);
    }
  </style>
  <label part="label"><slot>Progress</slot><progress part="bar"></progress></label>
`

export class ProgressBar extends HTMLElement {
  static observedAttributes = ['value', 'max']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  attributeChangedCallback(name, _oldValue, value) {
    const progress = this.shadowRoot.querySelector('progress')
    if (value === null) progress.removeAttribute(name)
    else progress.setAttribute(name, value)
  }
}

customElements.define('wcp-progress-bar', ProgressBar)
