import { catalogStory, persian } from './catalog-examples/helpers.js'
import { inputGroup } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Combine an input with start and end accessories without changing native input behavior.", inputGroup),
  title: "Forms/Input Group",
  component: 'wcp-input-group',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
