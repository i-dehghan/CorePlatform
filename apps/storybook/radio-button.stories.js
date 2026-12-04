import { html } from 'lit'
import { defaultFieldArgs, fieldPreview, persianDarkArgs } from './native-field-preview.js'
import '../../packages/web-components/radio-button.js'

export default {
  title: 'Forms/Radio Button',
  component: 'wcp-radio-button',
  tags: ['autodocs'],
  args: { ...defaultFieldArgs, selected: 'email' },
  parameters: { docs: { description: { component:
    'Slot a native radio input and a matching label. Use a fieldset and legend for the group and give the radios the same form name. Arrow keys move selection within the group.',
  } } },
  render: (args, { id }) => {
    const persian = args.lang === 'fa'
    const options = [['email', persian ? 'ایمیل' : 'Email'], ['sms', persian ? 'پیامک' : 'SMS']]
    return fieldPreview(args, html`
      <fieldset ?disabled=${args.disabled}>
        <legend>${persian ? 'روش ارسال' : 'Delivery method'}</legend>
        ${options.map(([value, label]) => html`
          <wcp-radio-button>
            <input id=${id + '-' + value} type="radio" name="value" value=${value} .checked=${args.selected === value}>
            <label slot="label" for=${id + '-' + value}>${label}</label>
          </wcp-radio-button>
        `)}
      </fieldset>
    `)
  },
}

export const Default = {}
export const Disabled = { args: { disabled: true } }
export const PersianDark = { args: persianDarkArgs }
