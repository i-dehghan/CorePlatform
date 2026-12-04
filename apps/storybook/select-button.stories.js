import { catalogStory, persian } from './catalog-examples/helpers.js'
import { selectButton } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot native radio or checkbox labels within a fieldset to make grouped choices.", selectButton),
  title: "Forms/Select Button",
  component: 'wcp-select-button',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
