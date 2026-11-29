import { html } from 'lit'
import '../../packages/design-tokens/components.css'

export const options = { lang: 'en', dir: 'ltr', theme: 'light' }
export const persian = { lang: 'fa', dir: 'rtl', theme: 'dark' }

export function frame(args, content) {
  return html`
    <main lang=${args.lang} dir=${args.dir} data-theme=${args.theme}
      style="display:grid;gap:1rem;max-inline-size:44rem;padding:1rem;background:var(--wcp-surface);color:var(--wcp-text)">
      ${content}
    </main>
  `
}

export function local(args, en, fa) {
  return args.lang === 'fa' ? fa : en
}
