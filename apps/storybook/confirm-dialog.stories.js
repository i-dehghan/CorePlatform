import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/confirm-dialog.js'

export default {
  title: 'Overlay/ConfirmDialog', component: 'wcp-confirm-dialog', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Call confirm({ title, message, acceptLabel, cancelLabel }) from a trigger. The promise resolves true on explicit confirmation and false on cancel or Escape.' } } },
  render: args => frame(args, html`
    <button type="button" @click=${async event => {
      const dialog = event.currentTarget.nextElementSibling
      const accepted = await dialog.confirm({
        title: local(args, 'Confirm', 'تأیید'),
        message: local(args, 'Save these changes?', 'تغییرات ذخیره شوند؟'),
        acceptLabel: local(args, 'Save', 'ذخیره'),
        cancelLabel: local(args, 'Cancel', 'انصراف'),
      })
      dialog.nextElementSibling.textContent = accepted ? local(args, 'Saved', 'ذخیره شد') : local(args, 'Cancelled', 'لغو شد')
    }}>${local(args, 'Review changes', 'بررسی تغییرات')}</button>
    <wcp-confirm-dialog></wcp-confirm-dialog><output></output>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
