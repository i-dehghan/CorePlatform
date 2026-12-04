import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/toast.js'

export default {
  title: 'Feedback/Toast', component: 'wcp-toast', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Call show(message) to display text in a polite status region. Call dismiss() or use the dismiss button. wcp-dismiss reports dismissal. The message stays visible until dismissal.' } } },
  render: args => frame(args, html`
    <button type="button" @click=${event => event.currentTarget.nextElementSibling.show(local(args, 'Changes saved.', 'تغییرات ذخیره شد.'))}>
      ${local(args, 'Show notification', 'نمایش اعلان')}
    </button>
    <wcp-toast lang=${args.lang}></wcp-toast>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
