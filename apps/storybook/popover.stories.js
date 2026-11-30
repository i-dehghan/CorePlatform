import { catalogStory, persian } from './catalog-examples/helpers.js'
import { popover } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Slot a trigger label and content. The native popover supports Escape and light dismiss.", popover),
  title: "Overlay/Popover",
  component: 'wcp-popover',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
