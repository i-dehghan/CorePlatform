import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/tag.js'

export default {
  title: 'Data/Tag', component: 'wcp-tag', tags: ['autodocs'],
  args: { ...options, variant: 'success' },
  parameters: { docs: { description: { component: 'Put a category name in the default slot. The variant attribute uses the shared info, success, warning and danger tokens. The label part allows CSS customization.' } } },
  render: args => frame(args, html`
    <div><wcp-tag variant=${args.variant}>${local(args, 'Internal', 'داخلی')}</wcp-tag></div>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
