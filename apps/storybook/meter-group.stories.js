import { catalogStory, persian } from './catalog-examples/helpers.js'
import { meterGroup } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot labeled native meter elements to present scalar measurements.", meterGroup),
  title: "Data/Meter Group",
  component: 'wcp-meter-group',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
