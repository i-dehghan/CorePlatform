import { catalogStory, persian } from './catalog-examples/helpers.js'
import { blockUi } from './catalog-examples/misc.js'

export default {
  ...catalogStory("Set blocked to make the default content inert and show the message slot.", blockUi),
  title: "Utilities/Block UI",
  component: 'wcp-block-ui',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
