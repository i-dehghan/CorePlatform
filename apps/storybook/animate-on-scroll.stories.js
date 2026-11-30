import { catalogStory, persian } from './catalog-examples/helpers.js'
import { animateOnScroll } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot content to animate its first entry into view. Reduced motion is respected.", animateOnScroll),
  title: "Utilities/Animate On Scroll",
  component: 'wcp-animate-on-scroll',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
