import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/input-number.js'

export default {
  title: 'Forms/Input Number',
  component: 'wcp-input-number',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, min: 1, max: 50, step: 1 },
  parameters: { docs: { description: { component:
    'Slot a native input of type number with a matching label. Set min, max and step on the input and use valueAsNumber when a numeric DOM value is needed.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-input-number>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'تعداد صندلی' : 'Seats'}</label>
      <input id=${id} name="value" type="number" min=${args.min} max=${args.max} step=${args.step}
        required ?disabled=${args.disabled}>
    </wcp-input-number>
  `),
}

export const Default = {}
export const Decimal = { args: { min: 0, step: .5 } }
export const PersianDark = { args: persianDarkArgs }
