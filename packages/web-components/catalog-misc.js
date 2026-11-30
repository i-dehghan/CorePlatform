import { defineElement, emit, label, on, slotted } from './catalog-core.js'

export const AnimateOnScroll = defineElement('animate-on-scroll', {
  styles: '@media(prefers-reduced-motion:no-preference){:host([visible]){animation:enter .35s ease-out}@keyframes enter{from{opacity:.3;transform:translateY(.5rem)}}}',
  connect(host) {
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        host.setAttribute('visible', '')
        observer.disconnect()
        emit(host, 'enter', {})
      }
    })
    observer.observe(host)
    return () => observer.disconnect()
  },
})
export const AutoFocus = defineElement('auto-focus', {
  connect(host, root, signal) {
    const focus = () => {
      const target = slotted(root).find(element => element.matches('button,input,select,textarea,[tabindex]'))
      if (target && !target.disabled && !host.hasAttribute('disabled') &&
          document.activeElement === document.body) target.focus()
    }
    on(root.querySelector('slot'), 'slotchange', focus, signal)
    queueMicrotask(() => { if (!signal.aborted) focus() })
  },
})
export const Bind = defineElement('bind', {
  connect(host, root, signal) {
    let previous
    function restore() {
      if (!previous) return
      const { target, name, value } = previous
      if (value === null) target.removeAttribute(name)
      else target.setAttribute(name, value)
      previous = undefined
    }
    const update = () => {
      restore()
      const target = slotted(root)[0]
      const name = host.getAttribute('attribute')
      if (!target || !/^(?:aria-[a-z0-9-]+|data-[a-z0-9-]+|title|dir|lang|placeholder|tabindex)$/.test(name ?? '')) return
      previous = { target, name, value: target.getAttribute(name) }
      if (host.hasAttribute('value')) target.setAttribute(name, host.getAttribute('value'))
      else target.removeAttribute(name)
    }
    const observer = new MutationObserver(update)
    observer.observe(host, { attributes: true, attributeFilter: ['attribute','value'] })
    on(root.querySelector('slot'), 'slotchange', update, signal)
    update()
    return () => { observer.disconnect(); restore() }
  },
})
export const BlockUI = defineElement('block-ui', {
  markup: '<slot></slot><div part="overlay" role="status" hidden><slot name="message">Working…</slot></div>',
  styles: ':host{position:relative} [part=overlay]:not([hidden]){position:absolute;inset:0;display:grid;place-items:center;background:var(--wcp-surface,#fff);opacity:.92}',
  connect(host, root, signal) {
    const prior = new Map()
    const restore = () => {
      for (const [element, value] of prior) element.inert = value
      prior.clear()
    }
    const sync = () => {
      restore()
      const blocked = host.hasAttribute('blocked')
      root.querySelector('[part=overlay]').hidden = !blocked
      if (blocked) for (const element of slotted(root)) {
        prior.set(element, element.inert)
        element.inert = true
      }
    }
    const observer = new MutationObserver(sync)
    observer.observe(host, { attributes: true, attributeFilter: ['blocked'] })
    on(root.querySelector('slot'), 'slotchange', sync, signal)
    sync()
    return () => { observer.disconnect(); restore() }
  },
})
export const Chip = defineElement('chip', {
  markup: '<span part="chip"><slot></slot><button type="button" hidden>×</button></span>',
  styles: ':host{display:inline-block} span{display:inline-flex;align-items:center;gap:.375rem;border-radius:1rem;padding:.25rem .625rem;background:var(--wcp-info-surface,#e8f1ff);color:var(--wcp-info-text,#173f73)} button{padding:.125rem .35rem}',
  connect(host, root, signal) {
    const button = root.querySelector('button')
    button.hidden = !host.hasAttribute('removable')
    button.setAttribute('aria-label', label(host, 'Remove chip', 'حذف برچسب'))
    on(button, 'click', () => { host.hidden = true; emit(host, 'remove', {}) }, signal)
  },
})
export const ClassNames = defineElement('class-names', {
  connect(host, root, signal) {
    let applied = []
    let target
    function sync() {
      if (target) target.classList.remove(...applied)
      target = slotted(root)[0]
      const names = (host.getAttribute('names') ?? '').trim().split(/\s+/).filter(Boolean)
      applied = target ? names.filter(name => !target.classList.contains(name)) : []
      target?.classList.add(...applied)
    }
    const observer = new MutationObserver(sync)
    observer.observe(host, { attributes: true, attributeFilter: ['names'] })
    on(root.querySelector('slot'), 'slotchange', sync, signal)
    sync()
    return () => { observer.disconnect(); target?.classList.remove(...applied) }
  },
})
export const Fluid = defineElement('fluid', {
  styles: '::slotted(*){box-sizing:border-box;inline-size:100%;max-inline-size:100%}',
})
export const FocusTrap = defineElement('focus-trap', {
  connect(host, _root, signal) {
    on(host, 'keydown', event => {
      if (event.key !== 'Tab' || host.hasAttribute('disabled')) return
      const nodes = [...host.querySelectorAll('a[href],button,input,select,textarea,[tabindex]')]
        .filter(node => !node.disabled && node.tabIndex >= 0 && node.getClientRects().length)
      if (!nodes.length) return
      const first = nodes[0]
      const last = nodes.at(-1)
      if (event.shiftKey && event.target === first) { event.preventDefault(); last.focus() }
      else if (!event.shiftKey && event.target === last) { event.preventDefault(); first.focus() }
    }, signal)
  },
})
export const Inplace = defineElement('inplace', {
  markup: '<button type="button" part="open"><slot name="display">Edit</slot></button><div part="editor" hidden><slot></slot><button type="button" part="close"></button></div>',
  styles: '[part=editor]:not([hidden]){display:flex;gap:.5rem;flex-wrap:wrap}',
  connect(host, root, signal) {
    const open = root.querySelector('[part=open]')
    const close = root.querySelector('[part=close]')
    const editor = root.querySelector('[part=editor]')
    close.textContent = label(host, 'Done', 'پایان')
    on(open, 'click', () => {
      open.hidden = true
      editor.hidden = false
      const target = slotted(root).find(node => node.matches('input,textarea,select,button'))
      const focusTarget = target ?? close
      focusTarget.focus()
      emit(host, 'edit', { active: true })
    }, signal)
    on(close, 'click', () => {
      editor.hidden = true
      open.hidden = false
      open.focus()
      emit(host, 'edit', { active: false })
    }, signal)
  },
})
export const MeterGroup = defineElement('meter-group', {
  styles: ':host{display:grid;gap:.375rem} ::slotted(meter){inline-size:100%}',
})
export const Ripple = defineElement('ripple', {
  styles: ':host{position:relative;overflow:hidden} i{position:absolute;inset:0;background:currentColor;opacity:0;pointer-events:none;border-radius:inherit}',
  markup: '<slot></slot><i aria-hidden="true"></i>',
  connect(host, root, signal) {
    let animation
    on(host, 'click', event => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
      const rect = host.getBoundingClientRect()
      const position = event.detail ? (event.clientX - rect.left) + 'px ' + (event.clientY - rect.top) + 'px' : 'center'
      const ripple = root.querySelector('i')
      ripple.style.transformOrigin = position
      animation?.cancel()
      animation = ripple.animate([{ transform: 'scale(.1)', opacity: .25 }, { transform: 'scale(1)', opacity: 0 }], 320)
    }, signal)
    return () => animation?.cancel()
  },
})
export const ScrollTop = defineElement('scroll-top', {
  markup: '<slot></slot><button type="button" part="top"></button>',
  styles: 'button{margin-block-start:.5rem}',
  connect(host, root, signal) {
    const button = root.querySelector('button')
    button.textContent = label(host, 'Back to top', 'بازگشت به بالا')
    on(button, 'click', () => {
      const target = slotted(root)[0]
      const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'
      if (target) target.scrollTo({ top: 0, behavior })
      else window.scrollTo({ top: 0, behavior })
    }, signal)
  },
})
export const StyleClass = defineElement('style-class', {
  markup: '<slot name="trigger"></slot><slot></slot>',
  connect(host, root, signal) {
    on(host, 'click', event => {
      const trigger = slotted(root, 'trigger')[0]
      const target = slotted(root)[0]
      const name = host.getAttribute('name')?.trim()
      if (!trigger?.contains(event.target) || !target || !name || /\s/.test(name)) return
      const active = target.classList.toggle(name)
      trigger.setAttribute('aria-pressed', String(active))
      emit(host, 'style-change', { active, name })
    }, signal)
  },
})
export const Terminal = defineElement('terminal', {
  markup: '<slot name="output"></slot><slot></slot>',
  styles: ':host{font-family:monospace} ::slotted([slot="output"]){white-space:pre-wrap;background:var(--wcp-surface,#fff);padding:.75rem;border:1px solid var(--wcp-border,#758196)}',
  connect(host, root, signal) {
    on(host, 'submit', event => {
      const form = slotted(root)[0]
      if (!(form instanceof HTMLFormElement) || event.target !== form) return
      event.preventDefault()
      const command = String(new FormData(form).get('command') ?? '').trim()
      if (!command) return
      const output = slotted(root, 'output')[0]
      if (output) output.textContent += '> ' + command + '\n'
      form.reset()
      emit(host, 'command', { command })
    }, signal)
  },
})
