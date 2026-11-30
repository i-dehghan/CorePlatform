import { defineElement, emit, label, on, slotted } from './catalog-core.js'

export const Panel = defineElement('panel', {
  markup: '<details open part="panel"><summary part="heading"><slot name="heading">Panel</slot></summary><div part="content"><slot></slot></div></details>',
  styles: 'details{border:1px solid var(--wcp-border,#758196);border-radius:.5rem;padding:.75rem;background:var(--wcp-surface,#fff)} summary{font-weight:650;cursor:pointer} div{padding-block-start:.75rem}',
  connect(host, root, signal) {
    const panel = root.querySelector('details')
    panel.open = !host.hasAttribute('collapsed')
    on(panel, 'toggle', () => {
      host.toggleAttribute('collapsed', !panel.open)
      emit(host, 'toggle', { open: panel.open })
    }, signal)
  },
})
export const ScrollArea = defineElement('scroll-area', {
  markup: '<section tabindex="0" role="region" part="viewport"><slot></slot></section>',
  styles: 'section{overflow:auto;max-block-size:var(--wcp-scroll-height,12rem);scrollbar-width:thin;padding:.75rem;border:1px solid var(--wcp-border,#758196)}',
  connect(host, root) { root.querySelector('section').setAttribute('aria-label', host.getAttribute('label') ?? label(host, 'Scrollable content', 'محتوای قابل پیمایش')) },
})
export const Splitter = defineElement('splitter', {
  markup: '<div><section><slot name="start"></slot></section><input type="range" min="20" max="80" value="50"><section><slot></slot></section></div>',
  styles: 'div{display:grid;grid-template-columns:minmax(0,var(--wcp-split,50%)) 3rem minmax(0,1fr);gap:.25rem} section{overflow:auto;padding:.5rem;border:1px solid var(--wcp-border,#758196)} input{min-inline-size:0;inline-size:100%;align-self:center}',
  connect(host, root, signal) {
    const input = root.querySelector('input')
    input.setAttribute('aria-label', label(host, 'Resize panels', 'تغییر اندازهٔ پنل‌ها'))
    if (host.hasAttribute('value')) input.value = host.getAttribute('value')
    const update = () => {
      root.querySelector('div').style.setProperty('--wcp-split', 'calc((100% - 3.5rem) * ' + input.valueAsNumber / 100 + ')')
      host.setAttribute('value', input.value)
      emit(host, 'resize', { percent: input.valueAsNumber })
    }
    on(input, 'input', update, signal)
    update()
  },
})

export const Stepper = defineElement('stepper', {
  markup: '<div part="controls"><button type="button" data-step="-1"></button><output></output><button type="button" data-step="1"></button></div><slot></slot>',
  styles: 'div{display:flex;align-items:center;gap:.5rem;margin-block-end:.75rem}',
  connect(host, root, signal) {
    const buttons = root.querySelectorAll('button')
    buttons[0].textContent = label(host, 'Back', 'قبلی')
    buttons[1].textContent = label(host, 'Next step', 'مرحلهٔ بعد')
    let index = Math.max(0, Math.trunc(Number(host.getAttribute('step'))) || 0)
    function render() {
      const panels = slotted(root)
      index = Math.min(index, Math.max(0, panels.length - 1))
      panels.forEach((panel, position) => { panel.hidden = position !== index })
      buttons[0].disabled = index === 0
      buttons[1].disabled = index >= panels.length - 1
      root.querySelector('output').textContent = panels.length ? (index + 1) + ' / ' + panels.length : ''
    }
    for (const button of buttons) on(button, 'click', () => {
      index += Number(button.dataset.step)
      render()
      host.setAttribute('step', index)
      emit(host, 'step-change', { index })
    }, signal)
    on(root.querySelector('slot'), 'slotchange', render, signal)
    render()
  },
})
