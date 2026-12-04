export function defineElement(name, { markup = '<slot></slot>', styles = '', connect } = {}) {
  const template = document.createElement('template')
  template.innerHTML = `<style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    button, input, select { font: inherit; color: inherit }
    button { background: var(--wcp-surface, #fff); border: 1px solid var(--wcp-border, #758196);
      border-radius: .375rem; padding: .4rem .65rem; cursor: pointer }
    button:disabled { opacity: .55; cursor: default }
    :focus-visible { outline: 2px solid currentColor; outline-offset: 2px }
    ${styles}
  </style>${markup}`
  class Component extends HTMLElement {
    #connection
    #cleanup

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
    }

    connectedCallback() {
      this.#connection = new AbortController()
      this.#cleanup = connect?.(this, this.shadowRoot, this.#connection.signal)
    }

    disconnectedCallback() {
      this.#connection.abort()
      this.#cleanup?.()
    }
  }
  customElements.define('wcp-' + name, Component)
  return Component
}

export function emit(host, name, detail) {
  host.dispatchEvent(new CustomEvent('wcp-' + name, { bubbles: true, composed: true, detail }))
}

export function on(target, name, handler, signal) {
  target?.addEventListener(name, handler, { signal })
}

export function slotted(root, name = '') {
  return root.querySelector(name ? `slot[name="${name}"]` : 'slot:not([name])')
    .assignedElements({ flatten: true })
}

export function label(host, en, fa) {
  return (host.closest('[lang]')?.lang ?? '').startsWith('fa') ? fa : en
}
