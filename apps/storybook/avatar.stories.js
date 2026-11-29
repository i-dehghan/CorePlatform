import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/avatar.js'

export default {
  title: 'Data/Avatar', component: 'wcp-avatar', tags: ['autodocs'],
  args: { ...options, shape: 'circle' },
  parameters: { docs: { description: { component: 'Place an image with appropriate alternative text or text initials in the default slot. Give unlabeled initials a name using role="img" and aria-label on the host. Configure the avatar size with --wcp-avatar-size.' } } },
  render: args => frame(args, html`
    <div><wcp-avatar shape=${args.shape} role="img" aria-label=${local(args, 'Aria Nasiri', 'آریا نصیری')}>
      ${local(args, 'AN', 'آن')}
    </wcp-avatar></div>
  `),
}
export const Initials = {}
export const Square = { args: { shape: 'square' } }
export const PersianDark = { args: persian }
