import { catalogStory, persian } from './catalog-examples/helpers.js'
import { compare } from './catalog-examples/media.js'

export default {
  ...catalogStory("Use before and after slots. The labeled range adjusts the reveal and reports wcp-compare-change.", compare),
  title: "Media/Compare",
  component: 'wcp-compare',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
