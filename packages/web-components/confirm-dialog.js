import { Dialog } from './dialog.js'

export class ConfirmDialog extends Dialog {
  #resolve

  constructor() {
    super()
    this.addEventListener('wcp-close', event => {
      if (event.target !== this) return
      this.#finish(event.detail.returnValue === 'accept')
    })
  }

  disconnectedCallback() {
    this.#finish(false)
    if (this.open) this.close()
  }

  #finish(accepted) {
    const resolve = this.#resolve
    this.#resolve = undefined
    resolve?.(accepted)
  }

  confirm({ title = 'Confirm', message, acceptLabel = 'Confirm', cancelLabel = 'Cancel' } = {}) {
    if (this.open || this.#resolve) throw new DOMException('A confirmation is already open', 'InvalidStateError')
    const root = this.shadowRoot
    const heading = root.querySelector('h2 slot')
    const content = root.querySelector('[part="content"] slot')
    const actions = root.querySelector('footer slot')
    heading.textContent = title
    content.textContent = message ?? ''
    const button = (label, value) => {
      const element = document.createElement('button')
      element.type = 'button'
      element.textContent = label
      element.addEventListener('click', () => this.close(value))
      return element
    }
    const cancel = button(cancelLabel, 'cancel')
    cancel.autofocus = true
    actions.replaceChildren(cancel, button(acceptLabel, 'accept'))
    this.showModal()
    return new Promise(resolve => {
      this.#resolve = resolve
    })
  }
}
customElements.define('wcp-confirm-dialog', ConfirmDialog)
