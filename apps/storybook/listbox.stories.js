import { catalogStory, persian } from './catalog-examples/helpers.js'
import { listbox } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot a native select with size greater than one and a label. Standard selection and FormData remain available.", listbox),
  title: "Forms/Listbox",
  component: 'wcp-listbox',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
