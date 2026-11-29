import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/textarea.js'

export default {
  title: 'Forms/Textarea',
  component: 'wcp-textarea',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, rows: 3 },
  parameters: { docs: { description: { component:
    'Slot a native textarea with a matching label. Native required, maxlength, rows, resize, keyboard input and FormData remain available.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-textarea>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'یادداشت' : 'Notes'}</label>
      <textarea id=${id} name="value" rows=${args.rows} maxlength="240" required ?disabled=${args.disabled}></textarea>
    </wcp-textarea>
  `),
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
