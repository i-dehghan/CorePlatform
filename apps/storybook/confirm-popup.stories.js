import { catalogStory, persian } from './catalog-examples/helpers.js'
import { confirmPopup } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Slot a trigger and message. A native popover provides confirm and cancel controls and emits wcp-confirm.", confirmPopup),
  title: "Overlay/Confirm Popup",
  component: 'wcp-confirm-popup',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
