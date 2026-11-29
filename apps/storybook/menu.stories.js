import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/menu.js'

export default {
  title: 'Navigation/Menu', component: 'wcp-menu', tags: ['autodocs'],
  args: { ...options, horizontal: false },
  parameters: { docs: { description: { component: 'Use a native list of navigation links in the default slot. Put the menu in a named nav landmark. Set horizontal to arrange links in a row.' } } },
  render: args => frame(args, html`
    <nav aria-label=${local(args, 'Admin', 'مدیریت')}>
      <wcp-menu ?horizontal=${args.horizontal}>
        <ul>
          <li><a style="color:inherit" href="#users">${local(args, 'Users', 'کاربران')}</a></li>
          <li><a style="color:inherit" href="#settings">${local(args, 'Settings', 'تنظیمات')}</a></li>
        </ul>
      </wcp-menu>
    </nav>
  `),
}
export const Vertical = {}
export const Horizontal = { args: { horizontal: true } }
export const PersianDark = { args: persian }
