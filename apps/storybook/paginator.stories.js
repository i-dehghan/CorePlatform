import { html } from 'lit'
import { frame, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/paginator.js'

export default {
  title: 'Data/Paginator', component: 'wcp-paginator', tags: ['autodocs'],
  args: { ...options, total: 42, pageSize: 10, page: 1 },
  parameters: { docs: { description: { component: 'Set total, page-size and one-based page. pageSizes accepts a list of positive integers. wcp-page-change reports page and pageSize for an in-memory or remote data source.' } } },
  render: args => frame(args, html`
    <wcp-paginator lang=${args.lang} total=${args.total} page-size=${args.pageSize} page=${args.page}
      @wcp-page-change=${event => { event.target.nextElementSibling.textContent = JSON.stringify(event.detail) }}>
    </wcp-paginator>
    <output></output>
  `),
}
export const Default = {}
export const LastPage = { args: { page: 5 } }
export const PersianDark = { args: persian }
