import { catalogStory, persian } from './catalog-examples/helpers.js'
import { contextMenu } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Slot a focusable target and action controls. Open with right click or a platform context-menu key.", contextMenu),
  title: "Navigation/Context Menu",
  component: 'wcp-context-menu',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
