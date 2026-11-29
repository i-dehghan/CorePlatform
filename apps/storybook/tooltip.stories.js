import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/tooltip.js'

export default {
  title: 'Overlay/Tooltip', component: 'wcp-tooltip', tags: ['autodocs'], args: options,
  parameters: { docs: { description: { component: 'Place a focusable trigger in the default slot and a short explanation in the tip slot. Associate them with aria-describedby and a unique ID. Hover or focus opens the tip and Escape dismisses it.' } } },
  render: (args, { id }) => frame(args, html`
    <wcp-tooltip>
      <button type="button" aria-describedby=${id + '-tip'}>${local(args, 'Export', 'خروجی')}</button>
      <span id=${id + '-tip'} slot="tip" role="tooltip">${local(args, 'Download a CSV file', 'دریافت فایل CSV')}</span>
    </wcp-tooltip>
  `),
}
export const Default = {}
export const PersianDark = { args: persian }
