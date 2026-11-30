import { catalogStory, persian } from './catalog-examples/helpers.js'
import { treeSelect } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot a nested disclosure tree with native choices and name the trigger in the label slot. wcp-value-change reports the selected node.", treeSelect),
  title: "Forms/Tree Select",
  component: 'wcp-tree-select',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
