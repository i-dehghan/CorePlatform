import { Dialog } from './dialog.js'
import { defineElement, emit, label, on } from './catalog-core.js'

const overlayStyles = `
  [popover] { margin:0; color:var(--wcp-text,#182436); background:var(--wcp-surface,#fff);
    border:1px solid var(--wcp-border,#758196); border-radius:.5rem; padding:.75rem;
    max-inline-size:min(22rem,calc(100vw - 1rem)); max-block-size:70vh; overflow:auto; }
  div[part=buttons] { display:flex; gap:.5rem; flex-wrap:wrap }
`

function place(popup, x, y) {
  const width = popup.offsetWidth
  const height = popup.offsetHeight
  popup.style.left = Math.max(8, Math.min(x, innerWidth - width - 8)) + 'px'
  popup.style.top = Math.max(8, Math.min(y, innerHeight - height - 8)) + 'px'
}

function popupComponent(name, { primary = false, context = false, confirmation = false } = {}) {
  const button = primary ? '<button type="button" data-main><slot name="primary">Run</slot></button>' : ''
  const trigger = context ? '<slot name="target"></slot>' : '<button type="button" popovertarget="popup" data-trigger><slot name="trigger">Open</slot></button>'
  const actions = confirmation
    ? '<div part="buttons"><button type="button" data-choice="cancel"></button><button type="button" data-choice="confirm"></button></div>'
    : ''
  return defineElement(name, {
    markup: `<div part="buttons">${button}${trigger}</div><div popover id="popup" part="popup"><slot></slot>${actions}</div>`,
    styles: overlayStyles,
    connect(host, root, signal) {
      const popup = root.querySelector('[popover]')
      const opener = root.querySelector('[data-trigger]')
      const main = root.querySelector('[data-main]')
      if (opener) {
        opener.setAttribute('aria-expanded', 'false')
        on(popup, 'toggle', event => {
          const open = event.newState === 'open'
          opener.setAttribute('aria-expanded', String(open))
          if (open) {
            const rect = opener.getBoundingClientRect()
            const rtl = getComputedStyle(host).direction === 'rtl'
            place(popup, rtl ? rect.right - popup.offsetWidth : rect.left, rect.bottom + 4)
          }
        }, signal)
      }
      on(main, 'click', () => emit(host, 'action', { action: 'primary' }), signal)
      if (context) on(host, 'contextmenu', event => {
        event.preventDefault()
        popup.showPopover()
        place(popup, event.clientX, event.clientY)
        popup.querySelector('slot').assignedElements().find(element => element.matches('button'))?.focus()
      }, signal)
      if (confirmation) {
        const cancel = root.querySelector('[data-choice="cancel"]')
        const confirm = root.querySelector('[data-choice="confirm"]')
        cancel.textContent = label(host, 'Cancel', 'انصراف')
        confirm.textContent = label(host, 'Confirm', 'تأیید')
        for (const control of [cancel, confirm]) on(control, 'click', () => {
          popup.hidePopover()
          opener.focus()
          emit(host, 'confirm', { accepted: control === confirm })
        }, signal)
      }
      on(host, 'click', event => {
        const action = event.target.closest('[data-action]')
        if (!action || !host.contains(action) || !popup.matches(':popover-open')) return
        popup.hidePopover()
        opener?.focus()
        emit(host, 'action', { action: action.dataset.action })
      }, signal)
    },
  })
}
export const Popover = popupComponent('popover')
export const ConfirmPopup = popupComponent('confirm-popup', { confirmation: true })
export const SplitButton = popupComponent('split-button', { primary: true })
export const SpeedDial = popupComponent('speed-dial')
export const ContextMenu = popupComponent('context-menu', { context: true })

export class DynamicDialog extends Dialog {
  #pending

  constructor() {
    super()
    this.addEventListener('wcp-close', event => {
      if (event.target === this) this.#finish(event.detail.returnValue)
    })
  }

  #finish(value) {
    if (!this.#pending) return
    const { elements, resolve } = this.#pending
    this.#pending = undefined
    for (const element of elements) element.remove()
    resolve(value)
  }

  disconnectedCallback() {
    this.#finish('')
    if (this.open) this.close()
  }

  showContent(content, { title = 'Details', closeLabel = 'Close' } = {}) {
    if (!this.isConnected || this.open || this.#pending || !(content instanceof HTMLElement) || content.isConnected) {
      throw new DOMException('Provide a detached element and a closed, connected dialog', 'InvalidStateError')
    }
    const heading = document.createElement('span')
    heading.slot = 'heading'
    heading.textContent = title
    const button = document.createElement('button')
    button.type = 'button'
    button.slot = 'actions'
    button.textContent = closeLabel
    button.addEventListener('click', () => this.close('closed'))
    const container = document.createElement('div')
    container.append(content)
    const elements = [heading, container, button]
    this.append(...elements)
    this.showModal()
    return new Promise(resolve => { this.#pending = { elements, resolve } })
  }
}

customElements.define('wcp-dynamic-dialog', DynamicDialog)
