import { catalogStory, persian } from './catalog-examples/helpers.js'
import { cascadeSelect } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot two native selects. Use data-parent on dependent options and listen for wcp-value-change.", cascadeSelect),
  title: "Forms/Cascade Select",
  component: 'wcp-cascade-select',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
