const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: grid; gap: .75rem; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    ::slotted([slot="tabs"]) { display: flex; flex-wrap: wrap; gap: .5rem }
    ::slotted([role="tabpanel"]) { padding: .75rem; border: 1px solid var(--wcp-border, #758196) }
  </style>
  <slot name="tabs"></slot><slot></slot>
`

export class Tabs extends HTMLElement {
  #events
  #observer = new MutationObserver(() => this.#sync())

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  connectedCallback() {
    this.#events = new AbortController()
    const signal = this.#events.signal
    this.addEventListener('click', event => this.#activate(event.target.closest('button[data-panel]')), { signal })
    this.addEventListener('keydown', event => this.#onKey(event), { signal })
    this.#observer.observe(this, { childList: true, subtree: true })
    this.#sync()
  }

  disconnectedCallback() {
    this.#events.abort()
    this.#observer.disconnect()
  }

  get #tabs() {
    return [...(this.querySelector(':scope > [slot="tabs"]')?.querySelectorAll('button[data-panel]') ?? [])]
  }

  #sync() {
    const tabs = this.#tabs
    const selected = tabs.find(tab => tab.getAttribute('aria-selected') === 'true' && !tab.disabled)
      ?? tabs.find(tab => !tab.disabled)
    this.#apply(selected, tabs)
  }

  #apply(selected, tabs) {
    this.querySelector(':scope > [slot="tabs"]')?.setAttribute('role', 'tablist')
    for (const tab of tabs) {
      const active = tab === selected
      tab.setAttribute('role', 'tab')
      tab.setAttribute('aria-controls', tab.dataset.panel)
      tab.setAttribute('aria-selected', String(active))
      tab.tabIndex = active ? 0 : -1
      const panel = [...this.children].find(element => element.id === tab.dataset.panel)
      if (panel) {
        panel.setAttribute('role', 'tabpanel')
        panel.setAttribute('aria-labelledby', tab.id)
        panel.hidden = !active
      }
    }
  }

  #activate(tab) {
    const tabs = this.#tabs
    if (!tab || tab.disabled || !tabs.includes(tab) || tab.getAttribute('aria-selected') === 'true') return
    this.#apply(tab, tabs)
    this.dispatchEvent(new CustomEvent('wcp-tab-change', {
      bubbles: true, composed: true, detail: { panel: tab.dataset.panel },
    }))
  }

  #onKey(event) {
    const tabs = this.#tabs.filter(tab => !tab.disabled)
    const index = tabs.indexOf(event.target)
    if (index < 0) return
    const rtl = getComputedStyle(this).direction === 'rtl'
    const direction = event.key === 'ArrowRight' ? (rtl ? -1 : 1) : (rtl ? 1 : -1)
    const destination = event.key === 'Home' ? tabs[0]
      : event.key === 'End' ? tabs.at(-1)
        : ['ArrowLeft', 'ArrowRight'].includes(event.key) ? tabs[(index + direction + tabs.length) % tabs.length]
          : undefined
    if (!destination) return
    event.preventDefault()
    destination.focus()
    this.#activate(destination)
  }
}

customElements.define('wcp-tabs', Tabs)
