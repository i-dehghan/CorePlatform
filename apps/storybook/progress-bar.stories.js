import { html, nothing } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/progress-bar.js'

export default {
  title: 'Feedback/Progress Bar',
  component: 'wcp-progress-bar',
  tags: ['autodocs'],
  args: { value: 45, max: 100, indeterminate: false, dir: 'ltr', lang: 'en', theme: 'light' },
  parameters: { docs: { description: { component:
    'Provide a label in the default slot. Set value and max for determinate progress, or omit value for indeterminate progress. Customize the label and bar CSS parts.',
  } } },
  render: ({ value, max, indeterminate, dir, lang, theme }) => html`
    <div dir=${dir} lang=${lang} data-theme=${theme}
      style="background:var(--wcp-surface);color:var(--wcp-text);max-inline-size:24rem;padding:1rem">
      <wcp-progress-bar value=${indeterminate ? nothing : value} max=${max}>
        ${lang === 'fa' ? 'پیشرفت بارگذاری' : 'Upload progress'}
      </wcp-progress-bar>
    </div>
  `,
}

export const Determinate = {}
export const Indeterminate = { args: { indeterminate: true } }
export const PersianDark = { args: { dir: 'rtl', lang: 'fa', theme: 'dark' } }
