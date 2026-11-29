import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/toggle-switch.js'

export default {
  title: 'Forms/Toggle Switch',
  component: 'wcp-toggle-switch',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, checked: false },
  parameters: { docs: { description: { component:
    'Slot a native checkbox with role="switch" and its label. Native checked, disabled and change behavior stay available. The form includes the value only in the on state.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-toggle-switch>
      <input id=${id} type="checkbox" role="switch" name="value" value="enabled"
        .checked=${args.checked} ?disabled=${args.disabled}>
      <label slot="label" for=${id}>${args.lang === 'fa' ? 'فعال‌سازی اعلان‌ها' : 'Enable notifications'}</label>
    </wcp-toggle-switch>
  `),
}

export const Default = {}
export const Disabled = { args: { checked: true, disabled: true } }
export const PersianDark = { args: { ...persianDarkArgs, checked: true } }
