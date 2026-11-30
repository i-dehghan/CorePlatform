import { catalogStory, persian } from './catalog-examples/helpers.js'
import { menubar } from './catalog-examples/menus.js'

export default {
  ...catalogStory("Slot a horizontal list of links inside a named navigation landmark. Standard Tab navigation is preserved.", menubar),
  title: "Navigation/Menubar",
  component: 'wcp-menubar',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
