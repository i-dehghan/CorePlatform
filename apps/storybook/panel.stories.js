import { catalogStory, persian } from './catalog-examples/helpers.js'
import { panel } from './catalog-examples/panels.js'

export default {
  ...catalogStory("Slot a heading and body into a native disclosure. The collapsed attribute initializes state and wcp-toggle reports changes.", panel),
  title: "Panel/Panel",
  component: 'wcp-panel',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
