import { catalogStory, persian } from './catalog-examples/helpers.js'
import { inplace } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Put preview content in display and a native editor in the default slot. Opening and closing report wcp-edit.", inplace),
  title: "Utilities/Inplace",
  component: 'wcp-inplace',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
