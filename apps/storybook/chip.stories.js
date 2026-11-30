import { catalogStory, persian } from './catalog-examples/helpers.js'
import { chip } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot a label and set removable to expose a native remove control and wcp-remove.", chip),
  title: "Data/Chip",
  component: 'wcp-chip',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
