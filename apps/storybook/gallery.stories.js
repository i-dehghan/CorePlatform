import { catalogStory, persian } from './catalog-examples/helpers.js'
import { gallery } from './catalog-examples/media.js'

export default {
  ...catalogStory("Slot labeled image or media slides. Optional data-thumbnail names the direct navigation controls.", gallery),
  title: "Media/Gallery",
  component: 'wcp-gallery',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
