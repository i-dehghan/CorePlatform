import { catalogStory, persian } from './catalog-examples/helpers.js'
import { speedDial } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Use the trigger slot and provide action buttons with data-action. wcp-action reports the chosen command.", speedDial),
  title: "Buttons/Speed Dial",
  component: 'wcp-speed-dial',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
