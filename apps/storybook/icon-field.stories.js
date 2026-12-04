import { catalogStory, persian } from './catalog-examples/helpers.js'
import { iconField } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Use start and end slots for icons and the default slot for the labeled input.", iconField),
  title: "Forms/Icon Field",
  component: 'wcp-icon-field',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
