import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/sidebar.js'
import '../../packages/web-components/menu.js'

export default {
  title: 'Navigation/Sidebar', component: 'wcp-sidebar', tags: ['autodocs'],
  args: { ...options, open: true },
  parameters: { docs: { description: { component: 'Use the heading and default slots for a collapsible inline navigation region. The open property reflects the native details state.' } } },
  render: args => frame(args, html`
    <wcp-sidebar .open=${args.open}>
      <span slot="heading">${local(args, 'Workspace', 'فضای کاری')}</span>
      <nav aria-label=${local(args, 'Workspace links', 'پیوندهای فضای کاری')}>
        <wcp-menu><ul><li><a style="color:inherit" href="#users">${local(args, 'Users', 'کاربران')}</a></li></ul></wcp-menu>
      </nav>
    </wcp-sidebar>
  `),
}
export const Expanded = {}
export const Collapsed = { args: { open: false } }
export const PersianDark = { args: persian }
