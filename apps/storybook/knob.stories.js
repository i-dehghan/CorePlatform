import { catalogStory, persian } from './catalog-examples/helpers.js'
import { knob } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Set min, max, step and value. Use a native keyboard-controlled range with numeric feedback.", knob),
  title: "Forms/Knob",
  component: 'wcp-knob',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
