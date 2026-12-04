import { catalogStory, persian } from './catalog-examples/helpers.js'
import { megaMenu } from './catalog-examples/menus.js'

export default {
  ...catalogStory("Slot a trigger button and grouped navigation sections. The trigger controls visibility and aria-expanded.", megaMenu),
  title: "Navigation/Mega Menu",
  component: 'wcp-mega-menu',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
