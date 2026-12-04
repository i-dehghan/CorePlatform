import { catalogStory, persian } from './catalog-examples/helpers.js'
import { styleClass } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Use trigger and default slots and set name to a class token to toggle on activation.", styleClass),
  title: "Utilities/Style Class",
  component: 'wcp-style-class',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
