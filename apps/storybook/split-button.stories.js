import { catalogStory, persian } from './catalog-examples/helpers.js'
import { splitButton } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Place text in the primary and trigger slots and provide additional buttons marked with data-action.", splitButton),
  title: "Buttons/Split Button",
  component: 'wcp-split-button',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
