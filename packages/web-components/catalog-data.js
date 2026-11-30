import { defineElement, emit, label, on, slotted } from './catalog-core.js'

export const DataView = defineElement('data-view', {
  markup: '<button type="button" part="layout"></button><div part="items"><slot></slot></div>',
  styles: 'div{display:grid;gap:.75rem;margin-block-start:.75rem} :host([layout="grid"]) div{grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr))}',
  connect(host, root, signal) {
    const button = root.querySelector('button')
    const update = () => {
      const grid = host.getAttribute('layout') === 'grid'
      button.textContent = grid ? label(host, 'List view', 'نمای فهرست') : label(host, 'Grid view', 'نمای شبکه‌ای')
      button.setAttribute('aria-pressed', String(grid))
      button.setAttribute('aria-label', label(host, 'Grid layout', 'چیدمان شبکه‌ای'))
    }
    on(button, 'click', () => {
      const layout = host.getAttribute('layout') === 'grid' ? 'list' : 'grid'
      host.setAttribute('layout', layout)
      update()
      emit(host, 'layout-change', { layout })
    }, signal)
    update()
  },
})

export const OrderList = defineElement('order-list', {
  markup: '<slot></slot><div><button type="button" data-step="-1"></button> <button type="button" data-step="1"></button></div>',
  styles: 'div{margin-block-start:.5rem} ::slotted(select){min-inline-size:10rem}',
  connect(host, root, signal) {
    const buttons = root.querySelectorAll('button')
    buttons[0].textContent = label(host, 'Move up', 'انتقال به بالا')
    buttons[1].textContent = label(host, 'Move down', 'انتقال به پایین')
    for (const button of buttons) on(button, 'click', () => {
      const select = slotted(root).find(node => node instanceof HTMLSelectElement)
      const current = select?.options[select.selectedIndex]
      const other = current && select.options[select.selectedIndex + Number(button.dataset.step)]
      if (!other) return
      if (Number(button.dataset.step) < 0) other.before(current)
      else other.after(current)
      current.selected = true
      emit(host, 'order-change', { values: [...select.options].map(option => option.value) })
    }, signal)
  },
})

export const PickList = defineElement('pick-list', {
  markup: '<div><slot name="source"></slot><section><button type="button" data-direction="add"></button><button type="button" data-direction="remove"></button></section><slot name="target"></slot></div>',
  styles: 'div{display:flex;flex-wrap:wrap;align-items:center;gap:.75rem} section{display:grid;gap:.375rem}',
  connect(host, root, signal) {
    const buttons = root.querySelectorAll('button')
    buttons[0].textContent = label(host, 'Add selected', 'افزودن انتخاب‌ها')
    buttons[1].textContent = label(host, 'Remove selected', 'حذف انتخاب‌ها')
    for (const button of buttons) on(button, 'click', () => {
      const source = slotted(root, 'source')[0]
      const target = slotted(root, 'target')[0]
      if (!(source instanceof HTMLSelectElement) || !(target instanceof HTMLSelectElement)) return
      const [from, to] = button.dataset.direction === 'add' ? [source, target] : [target, source]
      for (const option of [...from.selectedOptions]) {
        option.selected = false
        to.append(option)
      }
      emit(host, 'selection-change', { values: [...target.options].map(option => option.value) })
    }, signal)
  },
})

export const OrgChart = defineElement('org-chart', {
  styles: '::slotted(ul){display:grid;gap:.75rem;padding:1rem 2rem;border:1px solid var(--wcp-border,#758196);border-radius:.5rem;background:var(--wcp-surface,#fff)}',
})
export const Timeline = defineElement('timeline', {
  styles: '::slotted(ol){margin:0;padding-block:.5rem;padding-inline-start:1.5rem;border-inline-start:3px solid var(--wcp-info-text,#173f73)}',
})
export const Tree = defineElement('tree', {
  styles: '::slotted(ul){padding-inline-start:1.25rem;margin:0}',
  connect(host, _root, signal) {
    on(host, 'click', event => {
      const button = event.target.closest('button[data-node]')
      if (button && host.contains(button)) emit(host, 'node-select', { value: button.dataset.node })
    }, signal)
  },
})

export const TreeTable = defineElement('tree-table', {
  styles: ':host{overflow:auto} ::slotted(table){border-collapse:collapse;inline-size:100%}',
  connect(host, root, signal) {
    const state = new Map()
    function sync() {
      const rows = [...(slotted(root)[0]?.querySelectorAll('tr[data-node]') ?? [])]
      for (const row of rows) {
        const button = row.querySelector('button[data-branch]')
        if (button && !state.has(row.dataset.node)) state.set(row.dataset.node, button.getAttribute('aria-expanded') === 'true')
        if (button) button.setAttribute('aria-expanded', String(state.get(row.dataset.node)))
      }
      const byNode = new Map(rows.map(row => [row.dataset.node, row]))
      for (const row of rows) {
        let parent = row.dataset.parent
        let hidden = false
        const visited = new Set([row.dataset.node])
        while (parent) {
          if (visited.has(parent) || !state.get(parent)) { hidden = true; break }
          visited.add(parent)
          parent = byNode.get(parent)?.dataset.parent
        }
        row.hidden = hidden
      }
    }
    on(root.querySelector('slot'), 'slotchange', sync, signal)
    on(host, 'click', event => {
      const button = event.target.closest('button[data-branch]')
      const key = button?.closest('tr[data-node]')?.dataset.node
      if (!key) return
      state.set(key, !state.get(key))
      sync()
      emit(host, 'branch-change', { key, expanded: state.get(key) })
    }, signal)
    sync()
  },
})

export const VirtualScroller = defineElement('virtual-scroller', {
  markup: '<slot hidden></slot><div part="viewport" tabindex="0" role="region"><div part="spacer"><div part="window"></div></div></div>',
  styles: '[part=viewport]{block-size:var(--wcp-viewport-height,12rem);overflow:auto;border:1px solid var(--wcp-border,#758196)} [part=spacer]{position:relative} [part=window]{position:absolute;inset-inline:0} [part=window]>div{box-sizing:border-box;overflow:hidden;padding:.25rem .5rem}',
  connect(host, root, signal) {
    const viewport = root.querySelector('[part=viewport]')
    viewport.setAttribute('aria-label', host.getAttribute('label') ?? label(host, 'Scrollable list', 'فهرست قابل پیمایش'))
    const spacer = root.querySelector('[part=spacer]')
    const window = root.querySelector('[part=window]')
    const rowHeight = Math.max(12, Number(host.getAttribute('row-height')) || 32)
    let previous = ''
    const render = () => {
      const source = slotted(root)[0]
      const items = source instanceof HTMLTemplateElement ? [...source.content.children] : []
      spacer.style.blockSize = items.length * rowHeight + 'px'
      const start = Math.max(0, Math.floor(viewport.scrollTop / rowHeight) - 2)
      const end = Math.min(items.length, start + Math.ceil(viewport.clientHeight / rowHeight) + 5)
      const key = start + ':' + end
      if (key === previous) return
      previous = key
      window.style.insetBlockStart = start * rowHeight + 'px'
      window.replaceChildren(...items.slice(start, end).map((item, offset) => {
        const row = document.createElement('div')
        row.style.blockSize = rowHeight + 'px'
        row.setAttribute('role', 'listitem')
        row.setAttribute('aria-posinset', String(start + offset + 1))
        row.setAttribute('aria-setsize', String(items.length))
        row.append(item.cloneNode(true))
        return row
      }))
      emit(host, 'range-change', { start, end })
    }
    window.setAttribute('role', 'list')
    on(viewport, 'scroll', render, signal)
    on(root.querySelector('slot'), 'slotchange', () => { previous = ''; render() }, signal)
    const resize = new ResizeObserver(render)
    resize.observe(viewport)
    render()
    return () => resize.disconnect()
  },
})
