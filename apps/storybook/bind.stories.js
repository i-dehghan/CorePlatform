import { catalogStory, persian } from './catalog-examples/helpers.js'
import { bind } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Set attribute and value for the first child. The allowlist covers descriptive and accessibility attributes.", bind),
  title: "Utilities/Bind",
  component: 'wcp-bind',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
