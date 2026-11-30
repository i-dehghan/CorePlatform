import { catalogStory, persian } from './catalog-examples/helpers.js'
import { scrollTop } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot a scroll container or omit it to target the page. The native button scrolls to the top.", scrollTop),
  title: "Utilities/Scroll Top",
  component: 'wcp-scroll-top',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
