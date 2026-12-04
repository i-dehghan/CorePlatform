import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/toolbar.js'

export default {
  title: 'Navigation/Toolbar', component: 'wcp-toolbar', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Group native controls in the default and end slots. Add an accessible name if exposing the group as a landmark. Native controls keep their normal Tab behavior.' } } },
  render: args => frame(args, html`
    <wcp-toolbar role="group" aria-label=${local(args, 'User actions', 'عملیات کاربران')}
      @click=${event => {
        if (event.target.matches('button')) event.currentTarget.nextElementSibling.textContent = event.target.textContent.trim()
      }}>
      <button type="button">${local(args, 'Add user', 'افزودن کاربر')}</button>
      <button slot="end" type="button">${local(args, 'Export', 'خروجی')}</button>
    </wcp-toolbar>
    <output></output>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
