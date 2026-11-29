import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/drawer.js'

export default {
  title: 'Overlay/Drawer', component: 'wcp-drawer', tags: ['autodocs'],
  args: { ...options, side: 'end' },
  argTypes: { side: { control: 'select', options: ['start', 'end'] } },
  parameters: { docs: { description: { component: 'Use the heading, content and actions slots. showModal opens the drawer, close or Escape closes it. The side attribute uses logical start or end and follows text direction.' } } },
  render: args => frame(args, html`
    <button type="button" @click=${event => event.currentTarget.nextElementSibling.showModal()}>${local(args, 'Open details', 'نمایش جزئیات')}</button>
    <wcp-drawer side=${args.side}>
      <span slot="heading">${local(args, 'User details', 'جزئیات کاربر')}</span>
      <p>${local(args, 'Membership information', 'اطلاعات عضویت')}</p>
      <button type="button" slot="actions" autofocus @click=${event => event.currentTarget.parentElement.close()}>
        ${local(args, 'Close', 'بستن')}
      </button>
    </wcp-drawer>
  `),
}
export const End = {}
export const Start = { args: { side: 'start' } }
export const PersianDark = { args: persian }
