import { catalogStory, persian } from './catalog-examples/helpers.js'
import { orgChart } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot a nested list to present organization hierarchy with standard document semantics.", orgChart),
  title: "Data/Org Chart",
  component: 'wcp-org-chart',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
