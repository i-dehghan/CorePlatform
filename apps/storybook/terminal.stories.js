import { catalogStory, persian } from './catalog-examples/helpers.js'
import { terminal } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Slot a form containing a command field and a log in output. Commands are emitted as text for the caller to handle.", terminal),
  title: "Utilities/Terminal",
  component: 'wcp-terminal',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
