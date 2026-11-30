import { catalogStory, persian } from './catalog-examples/helpers.js'
import { classNames } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Set a space-separated names attribute to update classes on the first child.", classNames),
  title: "Utilities/Class Names",
  component: 'wcp-class-names',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
