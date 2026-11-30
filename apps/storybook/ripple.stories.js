import { catalogStory, persian } from './catalog-examples/helpers.js'
import { ripple } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot an interactive element. Pointer or keyboard activation animates a decorative layer unless reduced motion is preferred.", ripple),
  title: "Utilities/Ripple",
  component: 'wcp-ripple',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
