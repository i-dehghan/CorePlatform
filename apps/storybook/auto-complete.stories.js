import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/auto-complete.js'

export default {
  title: 'Forms/AutoComplete', component: 'wcp-auto-complete', tags: ['autodocs'],
  args: { ...options, loading: false, limit: 10 },
  parameters: { docs: { description: { component: 'Set items to an array of strings and read or set value. wcp-query reports typing, and wcp-select reports the chosen value. Loading is controlled by the caller. Arrow keys navigate, Enter chooses and Escape closes.' } } },
  render: args => frame(args, html`
    <wcp-auto-complete lang=${args.lang} limit=${args.limit} ?loading=${args.loading}
      .items=${local(args, ['Aria', 'Dana', 'Nima'], ['آریا', 'دانا', 'نیما'])}
      @wcp-select=${event => { event.target.nextElementSibling.textContent = event.detail.value }}>
      ${local(args, 'Find a user', 'جست‌وجوی کاربر')}
    </wcp-auto-complete>
    <output></output>
  `),
}
export const Default = {}
export const Loading = { args: { loading: true } }
export const PersianDark = { args: persian }
