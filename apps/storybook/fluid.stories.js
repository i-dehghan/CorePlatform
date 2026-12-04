import { catalogStory, persian } from './catalog-examples/helpers.js'
import { fluid } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot controls or content that should fill the available inline size.", fluid),
  title: "Utilities/Fluid",
  component: 'wcp-fluid',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
