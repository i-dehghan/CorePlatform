import { catalogStory, persian } from './catalog-examples/helpers.js'
import { treeTable } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot a semantic table. Use data-node and data-parent on rows and data-branch on expansion controls.", treeTable),
  title: "Data/Tree Table",
  component: 'wcp-tree-table',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
