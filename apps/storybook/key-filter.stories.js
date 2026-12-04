import { catalogStory, persian } from './catalog-examples/helpers.js'
import { keyFilter } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Set mode to digits or letters. Input and paste are filtered while composition is respected.", keyFilter),
  title: "Forms/Key Filter",
  component: 'wcp-key-filter',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
