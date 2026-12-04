import { catalogStory, persian } from './catalog-examples/helpers.js'
import { stepper } from './catalog-examples/panels.js'

export default {
  ...catalogStory("Slot step panels in order. The previous and next buttons move between steps and emit wcp-step-change.", stepper),
  title: "Panel/Stepper",
  component: 'wcp-stepper',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
