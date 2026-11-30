import { catalogStory, persian } from './catalog-examples/helpers.js'
import { labelExample } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot a native label and match for with the form control ID. Set required to add a visible marker.", labelExample),
  title: "Forms/Label",
  component: 'wcp-label',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
