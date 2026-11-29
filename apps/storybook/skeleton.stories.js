import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/skeleton.js'

export default {
  title: 'Feedback/Skeleton', component: 'wcp-skeleton', tags: ['autodocs'],
  args: { ...options, shape: 'line' },
  parameters: { docs: { description: { component: 'Use as a decorative placeholder while a region is busy. Supply a separate status message for assistive technology. Set shape to circle or customize the width and height tokens. Reduced-motion settings disable the pulse.' } } },
  render: args => frame(args, html`
    <p role="status">${local(args, 'Loading profile…', 'در حال بارگذاری پروفایل…')}</p>
    <wcp-skeleton shape=${args.shape} style="--wcp-skeleton-width: 12rem; --wcp-skeleton-height: 1.25rem"></wcp-skeleton>
  `),
}
export const Line = {}
export const Circle = { args: { shape: 'circle' } }
export const PersianDark = { args: persian }
