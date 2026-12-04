import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/date-picker.js'

export default {
  title: 'Forms/Date Picker',
  component: 'wcp-date-picker',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, min: '2026-01-01', max: '2027-12-31' },
  parameters: { docs: { description: { component:
    'Slot a native input of type date with a matching label. The browser supplies its date chooser. Use min, max and required for validation. FormData emits an ISO calendar date.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-date-picker>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'تاریخ آغاز' : 'Start date'}</label>
      <input id=${id} name="value" type="date" min=${args.min} max=${args.max} required ?disabled=${args.disabled}>
    </wcp-date-picker>
  `),
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
