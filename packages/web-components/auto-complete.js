const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    label { display: grid; gap: .375rem; font-weight: 600 }
    input, ul {
      box-sizing: border-box; inline-size: 100%; font: inherit;
      background: var(--wcp-surface, #fff); color: inherit;
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem); padding: .625rem;
    }
    ul { margin-block: .25rem 0; list-style: none; max-block-size: 12rem; overflow: auto }
    li { padding: .375rem; cursor: pointer }
    li[aria-selected="true"], li:hover { background: var(--wcp-info-surface, #e8f1ff) }
    p { margin-block: .375rem 0 }
  </style>
  <label><slot>Search</slot><input part="input" role="combobox" aria-autocomplete="list"
    aria-controls="suggestions" aria-expanded="false" autocomplete="off"></label>
  <ul id="suggestions" part="list" role="listbox" hidden></ul>
  <p part="status" role="status" hidden></p>
`

export class AutoComplete extends HTMLElement {
  static observedAttributes = ['loading', 'lang', 'disabled', 'limit']
  #items = []
  #visible = []
  #active = -1
  #input
  #list
  #status
  #searching = false

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    root.append(template.content.cloneNode(true))
    this.#input = root.querySelector('input')
    this.#list = root.querySelector('ul')
    this.#status = root.querySelector('p')
    this.#input.addEventListener('input', () => {
      this.#searching = true
      this.#render()
      this.#emit('wcp-query', { value: this.value })
    })
    this.#input.addEventListener('keydown', event => this.#onKey(event))
    this.#input.addEventListener('blur', () => this.#close())
    this.#list.addEventListener('pointerdown', event => event.preventDefault())
    this.#list.addEventListener('click', event => {
      const option = event.target.closest('[role="option"]')
      if (option) this.#select(Number(option.dataset.index))
    })
  }

  set items(values) {
    if (!Array.isArray(values) || values.some(value => typeof value !== 'string')) {
      throw new TypeError('AutoComplete items must be an array of strings')
    }
    this.#items = [...values]
    this.#render()
  }

  get items() { return [...this.#items] }
  get value() { return this.#input.value }
  set value(value) {
    this.#input.value = value ?? ''
    this.#close()
  }

  attributeChangedCallback() {
    this.#input.disabled = this.hasAttribute('disabled')
    if (this.#input.disabled) this.#searching = false
    this.#render()
  }

  #emit(name, detail) {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }))
  }

  #close() {
    this.#searching = false
    this.#render()
  }

  #render() {
    const query = this.value.trim().toLowerCase()
    const loading = this.hasAttribute('loading')
    const limit = Number(this.getAttribute('limit'))
    const count = Number.isInteger(limit) && limit > 0 ? limit : 10
    this.#visible = this.#searching && !loading
      ? this.#items.filter(item => item.toLowerCase().includes(query)).slice(0, count)
      : []
    this.#list.replaceChildren(...this.#visible.map((item, index) => {
      const option = document.createElement('li')
      option.id = 'option-' + index
      option.dataset.index = index
      option.setAttribute('role', 'option')
      option.textContent = item
      return option
    }))
    this.#list.hidden = !this.#visible.length
    this.#input.setAttribute('aria-expanded', String(!this.#list.hidden))
    this.#highlight(-1)
    const persian = this.lang.startsWith('fa')
    const messages = persian ? ['در حال بارگذاری…', 'نتیجه‌ای یافت نشد.'] : ['Loading…', 'No results.']
    this.#status.hidden = !this.#searching || (!loading && this.#visible.length > 0)
    this.#status.textContent = this.#status.hidden ? '' : messages[loading ? 0 : 1]
  }

  #highlight(index) {
    this.#active = index
    for (const [position, option] of [...this.#list.children].entries()) {
      option.setAttribute('aria-selected', String(position === index))
    }
    if (index < 0) this.#input.removeAttribute('aria-activedescendant')
    else {
      const option = this.#list.children[index]
      this.#input.setAttribute('aria-activedescendant', option.id)
      option.scrollIntoView({ block: 'nearest' })
    }
  }

  #select(index) {
    if (index < 0 || index >= this.#visible.length) return
    const value = this.#visible[index]
    this.value = value
    this.#emit('wcp-select', { value })
  }

  #onKey(event) {
    if (event.isComposing) return
    if (event.key === 'Escape' && this.#searching) {
      event.preventDefault()
      this.#close()
    } else if (event.key === 'Enter' && this.#active >= 0) {
      event.preventDefault()
      this.#select(this.#active)
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      if (!this.#searching) {
        this.#searching = true
        this.#render()
      }
      const length = this.#visible.length
      if (!length) return
      const index = this.#active < 0
        ? (event.key === 'ArrowDown' ? 0 : length - 1)
        : (this.#active + (event.key === 'ArrowDown' ? 1 : -1) + length) % length
      this.#highlight(index)
    }
  }
}

customElements.define('wcp-auto-complete', AutoComplete)
