const template = document.createElement('template')
template.innerHTML = `
  <style>
    dialog {
      box-sizing: border-box;
      inline-size: min(30rem, calc(100vw - 2rem));
      max-block-size: calc(100dvh - 2rem);
      padding: var(--wcp-space, 1rem);
      border: 1px solid var(--wcp-border, #758196);
      border-radius: var(--wcp-radius, .5rem);
      background: var(--wcp-surface, #fff);
      color: var(--wcp-text, #182436);
      overflow-wrap: anywhere;
    }
    dialog::backdrop { background: rgb(0 0 0 / 55%) }
    h2 { margin-block: 0 .75rem }
    footer { display: flex; flex-wrap: wrap; gap: .5rem; margin-block-start: 1rem }
  </style>
  <dialog part="dialog" aria-labelledby="heading">
    <h2 id="heading" part="heading"><slot name="heading">Dialog</slot></h2>
    <div part="content"><slot></slot></div>
    <footer part="actions"><slot name="actions"></slot></footer>
  </dialog>
`

export class Dialog extends HTMLElement {
  #dialog

  constructor() {
    super()
    this.attachShadow({ mode: 'open' }).append(template.content.cloneNode(true))
    this.#dialog = this.shadowRoot.querySelector('dialog')
    this.#dialog.addEventListener('close', () => {
      this.dispatchEvent(new CustomEvent('wcp-close', {
        bubbles: true, composed: true, detail: { returnValue: this.#dialog.returnValue },
      }))
    })
  }

  get open() {
    return this.#dialog.open
  }

  showModal() {
    this.#dialog.returnValue = ''
    this.#dialog.showModal()
  }

  close(returnValue) {
    this.#dialog.close(returnValue)
  }
}

customElements.define('wcp-dialog', Dialog)
