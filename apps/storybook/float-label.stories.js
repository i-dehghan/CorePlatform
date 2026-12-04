import { catalogStory, persian } from './catalog-examples/helpers.js'
import { floatLabel } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot an input and a matching label. The label floats on focus or when the user enters a value.", floatLabel),
  title: "Forms/Float Label",
  component: 'wcp-float-label',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
