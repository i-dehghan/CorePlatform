import { defineElement, emit, label, on } from './catalog-core.js'

const nav = '::slotted(ul){display:flex;flex-wrap:wrap;gap:.75rem;align-items:center;list-style:none;margin:0;padding:0}'
export const Menubar = defineElement('menubar', {
  styles: nav + ' :host{padding:.75rem;border-block-end:1px solid var(--wcp-border,#758196)}',
})
export const Dock = defineElement('dock', {
  styles: nav + ' ::slotted(ul){justify-content:center;padding:.5rem;border-radius:1rem;background:var(--wcp-info-surface,#e8f1ff)}',
})
export const MegaMenu = defineElement('mega-menu', {
  styles: ':host{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,10rem),1fr));gap:1rem} ::slotted(section){padding:.75rem;border:1px solid var(--wcp-border,#758196)} ::slotted([slot="trigger"]){grid-column:1/-1}',
  markup: '<slot name="trigger"></slot><slot></slot>',
  connect(host, root, signal) {
    const trigger = () => root.querySelector('slot[name=trigger]').assignedElements()[0]
    const sync = value => {
      host.toggleAttribute('open', value)
      trigger()?.setAttribute('aria-expanded', String(value))
      for (const panel of root.querySelector('slot:not([name])').assignedElements()) panel.hidden = !value
    }
    for (const slot of root.querySelectorAll('slot')) on(slot, 'slotchange', () => sync(host.hasAttribute('open')), signal)
    on(host, 'click', event => {
      if (event.target.closest('[slot="trigger"]') === trigger()) sync(!host.hasAttribute('open'))
    }, signal)
    sync(host.hasAttribute('open'))
  },
})
export const TieredMenu = defineElement('tiered-menu', {
  styles: '::slotted(ul){list-style:none;padding-inline-start:0}',
  connect(host, _root, signal) {
    on(host, 'keydown', event => {
      if (event.key !== 'Escape') return
      const branch = event.target.closest('details[open]')
      if (!branch) return
      event.stopPropagation()
      branch.open = false
      branch.querySelector('summary')?.focus()
    }, signal)
  },
})
export const CommandMenu = defineElement('command-menu', {
  markup: '<label><span></span><input type="search" part="query"></label><slot></slot><p role="status"></p>',
  styles: 'label{display:grid;gap:.375rem} input{padding:.5rem} ::slotted(button){margin-block:.25rem;margin-inline-end:.25rem}',
  connect(host, root, signal) {
    const input = root.querySelector('input')
    const status = root.querySelector('p')
    const commands = () => root.querySelector('slot').assignedElements().filter(element => element.matches('[data-command]'))
    const filter = () => {
      const query = input.value.trim().toLocaleLowerCase()
      let count = 0
      for (const command of commands()) {
        command.hidden = !command.textContent.trim().toLocaleLowerCase().includes(query)
        if (!command.hidden) count++
      }
      status.textContent = count ? '' : label(host, 'No commands.', 'فرمانی یافت نشد.')
    }
    root.querySelector('label span').textContent = label(host, 'Search commands', 'جست‌وجوی فرمان‌ها')
    on(input, 'input', filter, signal)
    on(input, 'keydown', event => {
      if (event.key !== 'ArrowDown') return
      const result = commands().find(command => !command.hidden && !command.disabled)
      if (result) { event.preventDefault(); result.focus() }
    }, signal)
    on(host, 'click', event => {
      const command = event.target.closest('[data-command]')
      if (command && commands().includes(command)) emit(host, 'command', { command: command.dataset.command })
    }, signal)
  },
})
