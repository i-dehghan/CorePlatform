import { catalogStory, persian } from './catalog-examples/helpers.js'
import { timeline } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot an ordered list of events with time elements to preserve sequence and readable dates.", timeline),
  title: "Data/Timeline",
  component: 'wcp-timeline',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
