import { catalogStory, persian } from './catalog-examples/helpers.js'
import { autoFocus } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot a native focusable control. Existing user focus is preserved and disabled prevents automatic focus.", autoFocus),
  title: "Utilities/Auto Focus",
  component: 'wcp-auto-focus',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
