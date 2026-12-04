import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/breadcrumb.js'

export default {
  title: 'Navigation/Breadcrumb',
  component: 'wcp-breadcrumb',
  tags: ['autodocs'],
  args: { dir: 'ltr', lang: 'en', theme: 'light' },
  parameters: { docs: { description: { component:
    'Place an ordered list in the default slot and wrap it with a named nav landmark. Mark the current page with aria-current="page". Links keep their native keyboard behavior.',
  } } },
  render: ({ dir, lang, theme }) => html`
    <nav dir=${dir} lang=${lang} data-theme=${theme} aria-label=${lang === 'fa' ? 'مسیر صفحه' : 'Breadcrumb'}
      style="background:var(--wcp-surface);color:var(--wcp-text);padding:1rem">
      <wcp-breadcrumb>
        <ol>
          <li><a href="#home" style="color:inherit">${lang === 'fa' ? 'خانه' : 'Home'}</a></li>
          <li aria-current="page">${lang === 'fa' ? 'تنظیمات' : 'Settings'}</li>
        </ol>
      </wcp-breadcrumb>
    </nav>
  `,
}

export const Default = {}
export const PersianDark = { args: { dir: 'rtl', lang: 'fa', theme: 'dark' } }
