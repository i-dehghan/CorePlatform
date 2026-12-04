import { defineElement, emit, label, on, slotted } from './catalog-core.js'

const fieldStyles = `
  :host { position: relative }
  ::slotted(input) {
    box-sizing: border-box; inline-size: 100%; padding: .65rem; font: inherit;
    border: 1px solid var(--wcp-border, #758196); border-radius: .375rem;
    color: inherit; background: var(--wcp-surface, #fff);
  }
`
const field = '<slot name="label"></slot><slot></slot>'
const inlineField = '<div><slot name="start"></slot><slot></slot><slot name="end"></slot></div>'
const inlineStyles = 'div { display:flex;align-items:center;gap:.5rem } ::slotted(input) { min-inline-size:0;flex:1 }'

export const FloatLabel = defineElement('float-label', {
  markup: field,
  styles: fieldStyles + `
    ::slotted(label) { position:absolute;inset-inline-start:.65rem;inset-block-start:1rem;pointer-events:none }
    :host(:focus-within) ::slotted(label), :host([data-filled]) ::slotted(label) {
      inset-block-start:0;font-size:.75rem
    }
    ::slotted(input) { padding-block-start:1.15rem }
  `,
  connect(host, root, signal) {
    const sync = () => host.toggleAttribute('data-filled', Boolean(slotted(root)[0]?.value))
    on(root.querySelector('slot:not([name])'), 'slotchange', sync, signal)
    on(host, 'input', sync, signal)
    sync()
  },
})

export const IftaLabel = defineElement('ifta-label', {
  markup: field,
  styles: fieldStyles + '::slotted(label) { position:absolute;inset-inline-start:.65rem;inset-block-start:.2rem;font-size:.75rem } ::slotted(input) { padding-block-start:1.15rem }',
})
export const IconField = defineElement('icon-field', {
  markup: inlineField, styles: fieldStyles + inlineStyles,
})
export const InputGroup = defineElement('input-group', {
  markup: inlineField, styles: fieldStyles + inlineStyles +
    'div { border:1px solid var(--wcp-border,#758196);border-radius:.375rem;padding-inline:.5rem } ::slotted(input) { border:0 }',
})
export const Label = defineElement('label', {
  styles: '::slotted(label) { font-weight:650 } :host([required])::after { content:" *";color:var(--wcp-danger-text,#9b1c1c) }',
})
export const Listbox = defineElement('listbox', {
  styles: '::slotted(select) { min-inline-size:12rem;padding:.25rem;font:inherit;border:1px solid var(--wcp-border,#758196);border-radius:.375rem }',
})
export const SelectButton = defineElement('select-button', {
  styles: ':host { display:flex;gap:.375rem;flex-wrap:wrap } ::slotted(label) { border:1px solid var(--wcp-border,#758196);border-radius:.375rem;padding:.4rem .65rem }',
})

export const InputMask = defineElement('input-mask', {
  markup: field, styles: fieldStyles,
  connect(host, _root, signal) {
    on(host, 'input', event => {
      const input = event.target
      if (!(input instanceof HTMLInputElement) || event.isComposing) return
      const mask = host.getAttribute('mask') ?? '###-###'
      const digits = input.value.replace(/\D/g, '')
      let result = ''
      let position = 0
      for (const char of mask) {
        if (position >= digits.length) break
        result += char === '#' ? digits[position++] : char
      }
      input.value = result
    }, signal)
  },
})

export const KeyFilter = defineElement('key-filter', {
  markup: field, styles: fieldStyles,
  connect(host, _root, signal) {
    on(host, 'input', event => {
      if (event.isComposing || !(event.target instanceof HTMLInputElement)) return
      const illegal = host.getAttribute('mode') === 'letters' ? /[^\p{L}\s]/gu : /[^0-9]/g
      event.target.value = event.target.value.replace(illegal, '')
    }, signal)
  },
})

export const InputTags = defineElement('input-tags', {
  markup: '<slot name="label"></slot><slot></slot><ul part="tags"></ul>',
  styles: fieldStyles + 'ul{display:flex;gap:.5rem;flex-wrap:wrap;list-style:none;padding:0} li{display:flex;align-items:center;gap:.35rem}',
  connect(host, root, signal) {
    const list = root.querySelector('ul')
    const values = []
    const update = () => emit(host, 'tags-change', { values: [...values] })
    on(host, 'keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || !(event.target instanceof HTMLInputElement)) return
      event.preventDefault()
      const value = event.target.value.trim()
      if (!value || values.includes(value)) return
      values.push(value)
      const item = document.createElement('li')
      const remove = document.createElement('button')
      remove.type = 'button'
      remove.textContent = '×'
      remove.setAttribute('aria-label', label(host, 'Remove ', 'حذف ') + value)
      on(remove, 'click', () => {
        values.splice(values.indexOf(value), 1)
        item.remove()
        slotted(root)[0]?.focus()
        update()
      }, signal)
      item.append(value, remove)
      list.append(item)
      event.target.value = ''
      update()
    }, signal)
    return () => list.replaceChildren()
  },
})

export const Rating = defineElement('rating', {
  markup: '<fieldset><legend><slot>Rating</slot></legend><div></div></fieldset>',
  styles: 'fieldset{border:0;padding:0} label{display:inline-flex;align-items:center;gap:.2rem;margin-inline-end:.5rem}',
  connect(host, root, signal) {
    const count = Math.min(10, Math.max(1, Number(host.getAttribute('max')) || 5))
    const container = root.querySelector('div')
    container.replaceChildren(...Array.from({ length: count }, (_, index) => {
      const item = document.createElement('label')
      const input = document.createElement('input')
      input.type = 'radio'
      input.name = 'rating'
      input.value = String(index + 1)
      input.checked = Number(host.getAttribute('value')) === index + 1
      const display = document.createElement('span')
      display.textContent = '★ ' + (index + 1)
      item.append(input, display)
      on(input, 'change', () => {
        host.setAttribute('value', input.value)
        emit(host, 'value-change', { value: Number(input.value) })
      }, signal)
      return item
    }))
  },
})

export const Knob = defineElement('knob', {
  markup: '<label><slot>Value</slot><input type="range"></label><output></output>',
  styles: 'label{display:grid;gap:.4rem} output{display:grid;place-items:center;border:3px solid var(--wcp-border,#758196);border-radius:50%;inline-size:4rem;block-size:4rem}',
  connect(host, root, signal) {
    const input = root.querySelector('input')
    for (const name of ['min','max','step','value']) if (host.hasAttribute(name)) input.setAttribute(name, host.getAttribute(name))
    const output = root.querySelector('output')
    output.value = input.value
    on(input, 'input', () => {
      output.value = input.value
      host.setAttribute('value', input.value)
      emit(host, 'value-change', { value: input.valueAsNumber })
    }, signal)
  },
})

export const CascadeSelect = defineElement('cascade-select', {
  markup: '<slot></slot>',
  connect(host, root, signal) {
    const sync = () => {
      const [category, item] = slotted(root).filter(node => node instanceof HTMLSelectElement)
      if (!category || !item) return
      const current = item.value
      for (const option of item.options) {
        option.hidden = Boolean(option.dataset.parent) && option.dataset.parent !== category.value
        option.disabled = option.hidden
      }
      if ([...item.options].some(option => option.value === current && !option.disabled)) item.value = current
      else item.selectedIndex = [...item.options].findIndex(option => !option.disabled)
    }
    on(root.querySelector('slot'), 'slotchange', sync, signal)
    on(host, 'change', event => {
      sync()
      const [category, item] = slotted(root).filter(node => node instanceof HTMLSelectElement)
      if (category && item) emit(host, 'value-change', { parent: category.value, value: item.value })
    }, signal)
    sync()
  },
})

export const TreeSelect = defineElement('tree-select', {
  markup: '<details part="chooser"><summary><slot name="label">Select a node</slot></summary><slot></slot></details>',
  styles: 'summary{cursor:pointer} details{padding:.5rem;border:1px solid var(--wcp-border,#758196);border-radius:.375rem}',
  connect(host, root, signal) {
    on(host, 'change', event => {
      const node = event.target
      if (node instanceof HTMLInputElement && node.checked) {
        root.querySelector('details').open = false
        root.querySelector('summary').focus()
        emit(host, 'value-change', { value: node.value })
      }
    }, signal)
  },
})
