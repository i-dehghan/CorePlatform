import { catalogStory, persian } from './catalog-examples/helpers.js'
import { tree } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot nested lists with native disclosure branches. Buttons with data-node emit wcp-node-select.", tree),
  title: "Data/Tree",
  component: 'wcp-tree',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
