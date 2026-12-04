import { html } from 'lit'
import '../../packages/design-tokens/components.css'
import '../../packages/web-components/dialog.js'

export default {
  title: 'Overlay/Dialog',
  component: 'wcp-dialog',
  tags: ['autodocs'],
  args: { theme: 'light', lang: 'en', dir: 'ltr' },
  argTypes: { theme: { control: 'select', options: ['light', 'dark'] } },
  parameters: { docs: { description: { component:
    'Supply a heading, default content and actions. Call showModal() from a trigger and close(returnValue) from an action. Native dialog handles Escape, modal focus and focus restoration. Listen for wcp-close and read detail.returnValue. CSS parts are dialog, heading, content and actions.',
  } } },
  render: ({ theme, lang, dir }) => {
    const persian = lang === 'fa'
    return html`
      <div dir=${dir} lang=${lang} data-theme=${theme}>
        <button type="button" @click=${event => event.currentTarget.nextElementSibling.showModal()}>
          ${persian ? 'باز کردن پنجره' : 'Open dialog'}
        </button>
        <wcp-dialog @wcp-close=${event => {
          event.currentTarget.nextElementSibling.textContent = event.detail.returnValue
        }}>
          <span slot="heading">${persian ? 'تأیید تغییرات' : 'Confirm changes'}</span>
          <p>${persian ? 'تغییرات ذخیره شوند؟' : 'Save the changes?'}</p>
          <button slot="actions" type="button" autofocus
            @click=${event => event.currentTarget.parentElement.close('cancel')}>
            ${persian ? 'انصراف' : 'Cancel'}
          </button>
          <button slot="actions" type="button"
            @click=${event => event.currentTarget.parentElement.close('save')}>
            ${persian ? 'ذخیره' : 'Save'}
          </button>
        </wcp-dialog>
        <output></output>
      </div>
    `
  },
}

export const Default = {}
export const PersianDark = { args: { lang: 'fa', dir: 'rtl', theme: 'dark' } }
