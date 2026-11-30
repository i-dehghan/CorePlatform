import { catalogStory, persian } from './catalog-examples/helpers.js'
import { scrollArea } from './catalog-examples/panels.js'

export default {
  ...catalogStory("Slot the content of a named focusable region. Set label and --wcp-scroll-height.", scrollArea),
  title: "Panel/Scroll Area",
  component: 'wcp-scroll-area',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
