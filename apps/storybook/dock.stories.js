import { catalogStory, persian } from './catalog-examples/helpers.js'
import { dock } from './catalog-examples/menus.js'

export default {
  ...catalogStory("Slot a list of quick links inside a named navigation landmark.", dock),
  title: "Navigation/Dock",
  component: 'wcp-dock',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
