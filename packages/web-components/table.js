const template = document.createElement('template')
template.innerHTML = `
  <style>
    :host { display: block; color: var(--wcp-text, #182436) }
    :host([hidden]) { display: none }
    div { overflow: auto }
    table { border-collapse: collapse; inline-size: 100%; background: var(--wcp-surface, #fff) }
    caption, th, td { text-align: start; padding: .625rem .75rem }
    caption { font-weight: 700 }
    th, td { border-block-end: 1px solid var(--wcp-border, #758196) }
    th { background: var(--wcp-info-surface, #e8f1ff); color: var(--wcp-info-text, #173f73) }
    button { border: 0; background: transparent; color: inherit; font: inherit; cursor: pointer; padding: .25rem }
  </style>
  <div part="viewport">
    <table part="table">
      <caption><slot name="caption">Table</slot></caption>
      <thead></thead><tbody></tbody>
    </table>
  </div>
`

export class Table extends HTMLElement {
  static observedAttributes = ['loading', 'lang']
  #columns = []
  #rows = []
  #sort

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  set columns(columns) {
    this.#columns = columns.map(column => ({ ...column }))
    if (!this.#columns.some(column => column.key === this.#sort?.key && column.sortable)) this.#sort = undefined
    this.#render()
  }

  set rows(rows) {
    this.#rows = [...rows]
    this.#render()
  }

  connectedCallback() { this.#render() }
  attributeChangedCallback() { this.#render() }

  #setSort(key) {
    const direction = this.#sort?.key === key && this.#sort.direction === 'ascending'
      ? 'descending' : 'ascending'
    this.#sort = { key, direction }
    this.#render(key)
    this.dispatchEvent(new CustomEvent('wcp-sort-change', {
      bubbles: true, composed: true, detail: { ...this.#sort },
    }))
  }

  #render(focusKey) {
    const root = this.shadowRoot
    focusKey ??= root.activeElement?.dataset.columnKey
    const head = root.querySelector('thead')
    const row = document.createElement('tr')
    let focusButton
    for (const column of this.#columns) {
      const cell = document.createElement('th')
      cell.scope = 'col'
      if (this.#sort?.key === column.key) cell.setAttribute('aria-sort', this.#sort.direction)
      if (column.sortable) {
        const button = document.createElement('button')
        button.type = 'button'
        button.dataset.columnKey = column.key
        button.textContent = column.label
        if (this.#sort?.key === column.key) {
          const indicator = document.createElement('span')
          indicator.setAttribute('aria-hidden', 'true')
          indicator.textContent = this.#sort.direction === 'ascending' ? ' ↑' : ' ↓'
          button.append(indicator)
        }
        button.addEventListener('click', () => this.#setSort(column.key))
        if (column.key === focusKey) focusButton = button
        cell.append(button)
      } else cell.textContent = column.label
      row.append(cell)
    }
    head.replaceChildren(row)

    const body = root.querySelector('tbody')
    body.replaceChildren()
    const loading = this.hasAttribute('loading')
    root.querySelector('table').setAttribute('aria-busy', String(loading))
    if (loading || !this.#rows.length) {
      const cell = body.insertRow().insertCell()
      cell.colSpan = Math.max(this.#columns.length, 1)
      const persian = this.lang.startsWith('fa')
      cell.textContent = loading ? (persian ? 'در حال بارگذاری…' : 'Loading…') : (persian ? 'داده‌ای وجود ندارد.' : 'No rows.')
    } else {
      const records = [...this.#rows]
      if (this.#sort) {
        const { key, direction } = this.#sort
        const collator = new Intl.Collator(this.lang.startsWith('fa') ? 'fa' : 'en', { numeric: true })
        const factor = direction === 'ascending' ? 1 : -1
        records.sort((a, b) => factor * collator.compare(String(a[key] ?? ''), String(b[key] ?? '')))
      }
      for (const record of records) {
        const element = body.insertRow()
        for (const column of this.#columns) element.insertCell().textContent = record[column.key] ?? ''
      }
    }
    focusButton?.focus()
  }
}

customElements.define('wcp-table', Table)
