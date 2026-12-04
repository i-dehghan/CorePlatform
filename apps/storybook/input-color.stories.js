import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/input-color.js'

export default {
  title: 'Forms/Input Color',
  component: 'wcp-input-color',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, color: '#173f73' },
  parameters: { docs: { description: { component:
    'Slot a native input of type color and associate its label. The browser presents the color picker and submits its value as part of the form.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-input-color>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'رنگ برند' : 'Brand color'}</label>
      <input id=${id} type="color" name="value" .value=${args.color} ?disabled=${args.disabled}>
    </wcp-input-color>
  `),
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
