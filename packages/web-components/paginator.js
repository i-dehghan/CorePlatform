const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    nav { display: flex; align-items: center; flex-wrap: wrap; gap: .5rem }
    button, select {
      background: var(--wcp-surface, #fff); color: inherit;
      border: 1px solid var(--wcp-border, #758196); border-radius: .375rem;
      font: inherit; min-block-size: 2.5rem; padding-inline: .625rem;
    }
    button:disabled { opacity: .55 }
    output { min-inline-size: 5ch; text-align: center }
  </style>
  <nav part="navigation">
    <button type="button" part="previous"></button>
    <output aria-live="polite"></output>
    <button type="button" part="next"></button>
    <label><span></span> <select part="page-size"></select></label>
  </nav>
`

function positiveInteger(value, fallback) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number > 0 ? number : fallback
}

export class Paginator extends HTMLElement {
  static observedAttributes = ['page', 'page-size', 'total', 'lang']
  #sizes = [10, 25, 50]

  constructor() {
    super()
    const root = this.attachShadow({ mode: 'open' })
    root.append(template.content.cloneNode(true))
    root.querySelector('[part="previous"]').addEventListener('click', () => this.#change(this.page - 1))
    root.querySelector('[part="next"]').addEventListener('click', () => this.#change(this.page + 1))
    root.querySelector('select').addEventListener('change', event => {
      this.pageSize = Number(event.target.value)
      this.#change(1)
    })
  }

  connectedCallback() { this.#render() }
  attributeChangedCallback() { this.#render() }

  get total() { return positiveInteger(this.getAttribute('total'), 0) }
  set total(value) { this.setAttribute('total', value) }
  get pageSize() { return positiveInteger(this.getAttribute('page-size'), 10) }
  set pageSize(value) { this.setAttribute('page-size', value) }
  get pageCount() { return Math.max(1, Math.ceil(this.total / this.pageSize)) }
  get page() { return Math.min(positiveInteger(this.getAttribute('page'), 1), this.pageCount) }
  set page(value) { this.setAttribute('page', value) }

  set pageSizes(sizes) {
    if (!Array.isArray(sizes) || sizes.some(size => !Number.isSafeInteger(size) || size < 1)) {
      throw new TypeError('Page sizes must be positive integers')
    }
    this.#sizes = [...new Set(sizes)]
    this.#render()
  }

  #change(page) {
    this.page = Math.max(1, Math.min(page, this.pageCount))
    this.dispatchEvent(new CustomEvent('wcp-page-change', {
      bubbles: true, composed: true,
      detail: { page: this.page, pageSize: this.pageSize },
    }))
  }

  #render() {
    const root = this.shadowRoot
    const persian = this.lang.startsWith('fa')
    const [name, previous, next, size] = persian
      ? ['صفحه‌بندی', 'قبلی', 'بعدی', 'ردیف در صفحه']
      : ['Pagination', 'Previous', 'Next', 'Rows per page']
    root.querySelector('nav').setAttribute('aria-label', name)
    const prior = root.querySelector('[part="previous"]')
    const following = root.querySelector('[part="next"]')
    prior.textContent = previous
    following.textContent = next
    prior.disabled = this.page <= 1
    following.disabled = this.page >= this.pageCount
    const format = new Intl.NumberFormat(persian ? 'fa' : 'en')
    root.querySelector('output').textContent = format.format(this.page) + ' / ' + format.format(this.pageCount)
    root.querySelector('label span').textContent = size
    const select = root.querySelector('select')
    const sizes = [...new Set([...this.#sizes, this.pageSize])].sort((a, b) => a - b)
    if (sizes.join(',') !== select.dataset.sizes || select.lang !== (persian ? 'fa' : 'en')) {
      select.lang = persian ? 'fa' : 'en'
      select.dataset.sizes = sizes.join(',')
      select.replaceChildren(...sizes.map(number => new Option(format.format(number), String(number))))
    }
    select.value = String(this.pageSize)
  }
}

customElements.define('wcp-paginator', Paginator)
