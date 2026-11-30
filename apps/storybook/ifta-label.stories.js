import { catalogStory, persian } from './catalog-examples/helpers.js'
import { iftaLabel } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Slot a native input and matching label. The label remains visible inside the field area.", iftaLabel),
  title: "Forms/Ifta Label",
  component: 'wcp-ifta-label',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
