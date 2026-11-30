import { catalogStory, persian } from './catalog-examples/helpers.js'
import { inputMask } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot a text input. Set mask to a numeric pattern where # represents a digit.", inputMask),
  title: "Forms/Input Mask",
  component: 'wcp-input-mask',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
