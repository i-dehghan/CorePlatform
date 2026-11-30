import { catalogStory, persian } from './catalog-examples/helpers.js'
import { dynamicDialog } from './catalog-examples/overlays.js'

export default {
  ...catalogStory("Call showContent with a detached HTMLElement and a title. The returned promise resolves when the native modal closes.", dynamicDialog),
  title: "Overlay/Dynamic Dialog",
  component: 'wcp-dynamic-dialog',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
