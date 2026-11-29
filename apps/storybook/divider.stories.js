import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/divider.js'

export default {
  title: 'Panel/Divider',
  component: 'wcp-divider',
  tags: ['autodocs'],
  args: { variant: 'solid', dir: 'ltr', lang: 'en', theme: 'light' },
  argTypes: { variant: { control: 'select', options: ['solid', 'dashed'] } },
  parameters: { docs: { description: { component:
    'Place the element between distinct sections to expose a native separator. Set variant to dashed or style the line CSS part.',
  } } },
  render: ({ variant, dir, lang, theme }) => html`
    <div dir=${dir} lang=${lang} data-theme=${theme}
      style="background:var(--wcp-surface);color:var(--wcp-text);padding:1rem">
      <p>${lang === 'fa' ? 'تنظیمات حساب' : 'Account settings'}</p>
      <wcp-divider variant=${variant}></wcp-divider>
      <p>${lang === 'fa' ? 'تنظیمات اعلان‌ها' : 'Notification settings'}</p>
    </div>
  `,
}

export const Solid = {}
export const Dashed = { args: { variant: 'dashed' } }
export const PersianDark = { args: { dir: 'rtl', lang: 'fa', theme: 'dark' } }
