import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/tabs.js'

export default {
  title: 'Navigation/Tabs', component: 'wcp-tabs', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Assign a tab list to the tabs slot and put the target panel IDs in each button’s data-panel. IDs must be unique. Arrow keys switch tabs and wcp-tab-change reports the active panel.' } } },
  render: (args, { id }) => frame(args, html`
    <wcp-tabs>
      <div slot="tabs" aria-label=${local(args, 'User details', 'جزئیات کاربر')}>
        <button type="button" id=${id + '-profile'} data-panel=${id + '-info'}>${local(args, 'Profile', 'پروفایل')}</button>
        <button type="button" id=${id + '-access'} data-panel=${id + '-roles'}>${local(args, 'Access', 'دسترسی')}</button>
      </div>
      <section id=${id + '-info'}>${local(args, 'Contact information', 'اطلاعات تماس')}</section>
      <section id=${id + '-roles'}>${local(args, 'Assigned roles', 'نقش‌های تعیین‌شده')}</section>
    </wcp-tabs>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
