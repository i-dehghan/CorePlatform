import { catalogStory, persian } from './catalog-examples/helpers.js'
import { inputTags } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot an input. Press Enter to add a unique tag and remove it with its button. wcp-tags-change reports values.", inputTags),
  title: "Forms/Input Tags",
  component: 'wcp-input-tags',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
