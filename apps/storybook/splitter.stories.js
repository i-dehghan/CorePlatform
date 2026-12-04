import { catalogStory, persian } from './catalog-examples/helpers.js'
import { splitter } from './catalog-examples/panels.js'

export default {
  ...catalogStory("Use the start and default slots. Keyboard and pointer adjustments update panel proportions and emit wcp-resize.", splitter),
  title: "Panel/Splitter",
  component: 'wcp-splitter',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
