import { catalogStory, persian } from './catalog-examples/helpers.js'
import { tieredMenu } from './catalog-examples/menus.js'

export default {
  ...catalogStory("Slot nested native disclosure groups. Escape closes the current group and restores focus.", tieredMenu),
  title: "Navigation/Tiered Menu",
  component: 'wcp-tiered-menu',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
