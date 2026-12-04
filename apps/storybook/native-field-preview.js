import { html } from 'lit'
import '../../packages/design-tokens/components.css'

export function fieldPreview({ theme, lang, dir }, field) {
  return html`
    <form lang=${lang} dir=${dir} data-theme=${theme}
      style="background:var(--wcp-surface);color:var(--wcp-text);padding:1rem;max-inline-size:24rem"
      @submit=${event => {
        event.preventDefault()
        const form = event.currentTarget
        form.querySelector('output').textContent = new FormData(form).get('value') ?? ''
      }}>
      ${field}
      <button type="submit">${lang === 'fa' ? 'ارسال' : 'Submit'}</button>
      <output></output>
    </form>
  `
}

export const defaultFieldArgs = { disabled: false, theme: 'light', lang: 'en', dir: 'ltr' }
export const persianDarkArgs = { theme: 'dark', lang: 'fa', dir: 'rtl' }
