import { defineElement, emit, label, on, slotted } from './catalog-core.js'

function slides(name, thumbnails) {
  return defineElement(name, {
    markup: '<slot></slot><div part="controls"><button type="button" data-previous></button> <output></output> <button type="button" data-next></button></div><div part="thumbnails"></div>',
    styles: '[part=controls]{display:flex;justify-content:center;align-items:center;gap:.5rem;margin-block:.5rem} [part=thumbnails]{display:flex;gap:.375rem;flex-wrap:wrap} ::slotted(img){max-inline-size:100%;block-size:auto}',
    connect(host, root, signal) {
      let active = Math.max(0, Number(host.getAttribute('slide')) || 0)
      const previous = root.querySelector('[data-previous]')
      const next = root.querySelector('[data-next]')
      previous.textContent = label(host, 'Previous', 'قبلی')
      next.textContent = label(host, 'Next', 'بعدی')
      const thumbs = root.querySelector('[part=thumbnails]')
      function render(focusThumb = false) {
        const items = slotted(root)
        active = Math.min(active, Math.max(0, items.length - 1))
        items.forEach((item, index) => { item.hidden = index !== active })
        previous.disabled = active === 0
        next.disabled = active >= items.length - 1
        root.querySelector('output').textContent = items.length ? (active + 1) + ' / ' + items.length : ''
        if (!thumbnails) return
        thumbs.replaceChildren(...items.map((item, index) => {
          const button = document.createElement('button')
          button.type = 'button'
          button.textContent = item.getAttribute('data-thumbnail') ?? String(index + 1)
          button.setAttribute('aria-current', index === active ? 'true' : 'false')
          button.addEventListener('click', () => change(index, true))
          return button
        }))
        if (focusThumb) thumbs.children[active]?.focus()
      }
      function change(index, focusThumb = false) {
        active = index
        render(focusThumb)
        host.setAttribute('slide', active)
        emit(host, 'slide-change', { index: active })
      }
      on(previous, 'click', () => change(active - 1), signal)
      on(next, 'click', () => change(active + 1), signal)
      on(root.querySelector('slot'), 'slotchange', () => render(), signal)
      render()
    },
  })
}
export const Carousel = slides('carousel', false)
export const Gallery = slides('gallery', true)

export const Compare = defineElement('compare', {
  markup: '<div part="stage"><div part="before"><slot name="before"></slot></div><div part="after"><slot name="after"></slot></div></div><label><span></span><input type="range" min="0" max="100" value="50"></label>',
  styles: `
    [part=stage]{display:grid;overflow:hidden}
    [part=before],[part=after]{grid-area:1/1;min-inline-size:0}
    [part=after]{clip-path:inset(0 calc(100% - var(--wcp-compare,50%)) 0 0)}
    :host(:dir(rtl)) [part=after]{clip-path:inset(0 0 0 calc(100% - var(--wcp-compare,50%)))}
    ::slotted(img){display:block;inline-size:100%;object-fit:cover}
    label{display:grid;gap:.35rem;margin-block-start:.5rem}
  `,
  connect(host, root, signal) {
    const input = root.querySelector('input')
    root.querySelector('label span').textContent = label(host, 'Compare content', 'مقایسهٔ محتوا')
    if (host.hasAttribute('value')) input.value = host.getAttribute('value')
    const render = () => {
      root.querySelector('[part=stage]').style.setProperty('--wcp-compare', input.value + '%')
      host.setAttribute('value', input.value)
    }
    on(input, 'input', () => { render(); emit(host, 'compare-change', { value: input.valueAsNumber }) }, signal)
    render()
  },
})
