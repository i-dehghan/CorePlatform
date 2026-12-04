const messages = {
  en: { loading: 'Checking status…', healthy: 'Operational', unavailable: 'Unavailable' },
  fa: { loading: 'در حال بررسی وضعیت…', healthy: 'فعال', unavailable: 'خارج از دسترس' },
}

const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block }
    article {
      background: var(--wcp-status-surface, #fff);
      color: var(--wcp-status-text, #182436);
      border: 1px solid var(--wcp-status-border, #758196);
      border-radius: var(--wcp-status-radius, .5rem);
      padding: var(--wcp-status-spacing, 1rem);
      overflow-wrap: anywhere;
    }
    strong { display: block }
  </style>
  <article part="container">
    <strong part="label"><slot>Service</slot></strong>
    <span part="status" role="status"></span>
  </article>
`

export class ServiceStatus extends HTMLElement {
  static observedAttributes = ['state', 'lang']

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  get state() {
    const state = this.getAttribute('state')
    return Object.hasOwn(messages.en, state) ? state : 'loading'
  }

  set state(value) {
    this.setAttribute('state', value)
  }

  connectedCallback() {
    this.renderStatus()
  }

  attributeChangedCallback() {
    this.renderStatus()
  }

  renderStatus() {
    const language = this.lang.toLowerCase().split('-')[0] === 'fa' ? 'fa' : 'en'
    this.shadowRoot.querySelector('[role="status"]').textContent = messages[language][this.state]
  }
}

customElements.define('wcp-service-status', ServiceStatus)
