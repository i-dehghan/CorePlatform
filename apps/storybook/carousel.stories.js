import { catalogStory, persian } from './catalog-examples/helpers.js'
import { carousel } from './catalog-examples/media.js'

export default {
  ...catalogStory("Slot slides and use previous and next to navigate. wcp-slide-change reports the index.", carousel),
  title: "Media/Carousel",
  component: 'wcp-carousel',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
