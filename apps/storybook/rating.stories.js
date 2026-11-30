import { catalogStory, persian } from './catalog-examples/helpers.js'
import { rating } from './catalog-examples/forms.js'

export default {
  ...catalogStory("Set max and value for a named radio group. Use keyboard arrows and listen for wcp-value-change.", rating),
  title: "Forms/Rating",
  component: 'wcp-rating',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
