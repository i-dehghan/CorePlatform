import { catalogStory, persian } from './catalog-examples/helpers.js'
import { virtualScroller } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot a template of fixed-height records and set row-height. Only the visible window and overscan are rendered.", virtualScroller),
  title: "Data/Virtual Scroller",
  component: 'wcp-virtual-scroller',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
