import { catalogStory, persian } from './catalog-examples/helpers.js'
import { pickList } from './catalog-examples/data.js'

export default {
  ...catalogStory("Place native selects in source and target. Transfer selected records and listen for wcp-selection-change.", pickList),
  title: "Data/Pick List",
  component: 'wcp-pick-list',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
