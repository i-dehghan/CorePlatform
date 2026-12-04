import { catalogStory, persian } from './catalog-examples/helpers.js'
import { dataView } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot repeatable records and switch between list and grid. wcp-layout-change reports the selected layout.", dataView),
  title: "Data/Data View",
  component: 'wcp-data-view',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
