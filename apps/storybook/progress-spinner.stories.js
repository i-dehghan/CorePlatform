import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/progress-spinner.js'

export default {
  title: 'Feedback/Progress Spinner', component: 'wcp-progress-spinner', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Slot a concise status message for an operation without a known completion percentage. For numeric completion use Progress Bar. The spinner respects reduced-motion settings.' } } },
  render: args => frame(args, html`
    <wcp-progress-spinner>${local(args, 'Loading settings…', 'در حال بارگذاری تنظیمات…')}</wcp-progress-spinner>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
