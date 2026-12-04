import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/fieldset.js'

export default {
  title: 'Panel/Fieldset',
  component: 'wcp-fieldset',
  tags: ['autodocs'],
  args: defaultFieldArgs,
  parameters: { docs: { description: { component:
    'Slot a native fieldset with a legend and its controls. The fieldset retains native group naming and disabled behavior. Style the fieldset with the shared theme tokens.',
  } } },
  render: (args, { id }) => fieldPreview(args, html`
    <wcp-fieldset>
      <fieldset ?disabled=${args.disabled}>
        <legend>${args.lang === 'fa' ? 'تنظیمات تماس' : 'Contact settings'}</legend>
        <label for=${id}>${args.lang === 'fa' ? 'ایمیل' : 'Email'}</label>
        <input id=${id} type="email" name="value" dir="ltr">
      </fieldset>
    </wcp-fieldset>
  `),
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
