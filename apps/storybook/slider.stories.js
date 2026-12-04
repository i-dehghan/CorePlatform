import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/slider.js'

export default {
  title: 'Forms/Slider',
  component: 'wcp-slider',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, value: 40, step: 5 },
  parameters: { docs: { description: { component:
    'Slot a native input of type range and its label. Configure value, min, max and step on the input. Arrow keys move the value and the browser dispatches input and change.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-slider>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'بلندی صدا' : 'Volume'}</label>
      <input id=${id} name="value" type="range" min="0" max="100" step=${args.step}
        .value=${String(args.value)} ?disabled=${args.disabled}>
    </wcp-slider>
  `),
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
