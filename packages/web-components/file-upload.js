import { emit } from './catalog-core.js'

const template = document.createElement('template')
template.innerHTML = `<style>
  :host{display:block;border:1px dashed var(--wcp-border,#758196);border-radius:.5rem;padding:1rem}
  :host([hidden]){display:none} :host([dragging]){background:var(--wcp-info-surface,#e8f1ff)}
</style><slot></slot><output part="files" aria-live="polite"></output>`

export class FileUpload extends HTMLElement {
  #events

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
  }

  get #input() { return this.querySelector('input[type="file"]') }
  get files() { return [...(this.#input?.files ?? [])] }

  connectedCallback() {
    this.#events = new AbortController()
    const signal = this.#events.signal
    this.addEventListener('change', event => {
      if (event.target === this.#input) this.#report()
    }, { signal })
    this.addEventListener('dragover', event => {
      if (!this.#input || this.#input.disabled || !event.dataTransfer?.types.includes('Files')) return
      event.preventDefault()
      this.setAttribute('dragging', '')
    }, { signal })
    this.addEventListener('dragleave', () => this.removeAttribute('dragging'), { signal })
    this.addEventListener('drop', event => {
      if (!this.#input || this.#input.disabled || !event.dataTransfer?.files.length) return
      event.preventDefault()
      this.removeAttribute('dragging')
      const accepted = [...event.dataTransfer.files].filter(file => this.#accepts(file))
      if (!accepted.length) return
      const selection = new DataTransfer()
      for (const file of this.#input.multiple ? accepted : accepted.slice(0, 1)) selection.items.add(file)
      this.#input.files = selection.files
      this.#input.dispatchEvent(new Event('change', { bubbles: true }))
    }, { signal })
    this.#report(false)
  }

  disconnectedCallback() { this.#events.abort() }

  #accepts(file) {
    const specifiers = this.#input.accept.toLowerCase().split(',').map(item => item.trim()).filter(Boolean)
    return !specifiers.length || specifiers.some(specifier =>
      specifier.startsWith('.') ? file.name.toLowerCase().endsWith(specifier)
        : specifier.endsWith('/*') ? file.type.toLowerCase().startsWith(specifier.slice(0, -1))
          : file.type.toLowerCase() === specifier)
  }

  #report(announce = true) {
    this.shadowRoot.querySelector('output').textContent = this.files.map(file => file.name).join(', ')
    if (announce) emit(this, 'files-change', { files: this.files })
  }

  async upload(url, { signal, headers } = {}) {
    const files = this.files
    if (!files.length) throw new DOMException('Choose files first', 'InvalidStateError')
    const data = new FormData()
    for (const file of files) data.append(this.#input.name || 'files', file)
    const requestHeaders = new Headers(headers)
    requestHeaders.delete('content-type')
    const response = await fetch(url, { method: 'POST', body: data, signal, headers: requestHeaders })
    if (!response.ok) throw new Error('Upload failed with HTTP ' + response.status)
    emit(this, 'upload', { status: response.status })
    return response
  }
}

customElements.define('wcp-file-upload', FileUpload)
