import { catalogStory, persian } from './catalog-examples/helpers.js'
import { orderList } from './catalog-examples/data.js'

export default {
  ...catalogStory("Slot a select list and move the current item with the reorder buttons. wcp-order-change reports the new order.", orderList),
  title: "Data/Order List",
  component: 'wcp-order-list',
  tags: ['autodocs'],
}

export const Default = {}
export const PersianDark = { args: persian }
