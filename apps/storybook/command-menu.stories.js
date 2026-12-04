import { catalogStory, persian } from './catalog-examples/helpers.js'
import { commandMenu } from './catalog-examples/menus.js'

export default {
  ...catalogStory("Provide buttons with data-command. Type to filter, Arrow Down focuses the first result and wcp-command reports activation.", commandMenu),
  title: "Navigation/Command Menu",
  component: 'wcp-command-menu',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
