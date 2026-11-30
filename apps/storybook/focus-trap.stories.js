import { catalogStory, persian } from './catalog-examples/helpers.js'
import { focusTrap } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot light DOM controls. Tab and Shift+Tab wrap inside the region. Set disabled to opt out.", focusTrap),
  title: "Utilities/Focus Trap",
  component: 'wcp-focus-trap',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
