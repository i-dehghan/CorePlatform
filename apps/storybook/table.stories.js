import { html } from 'lit'
import { frame, local, options, persian } from './priority-story-shell.js'
import '../../packages/web-components/auto-complete.js'
import '../../packages/web-components/paginator.js'
import '../../packages/web-components/table.js'

const users = [
  { name: 'Nima', fa: 'نیما', role: 'Admin', faRole: 'مدیر' },
  { name: 'Aria', fa: 'آریا', role: 'Member', faRole: 'عضو' },
  { name: 'Dana', fa: 'دانا', role: 'Member', faRole: 'عضو' },
  { name: 'Sara', fa: 'سارا', role: 'Admin', faRole: 'مدیر' },
  { name: 'Yara', fa: 'یارا', role: 'Member', faRole: 'عضو' },
]

export default {
  title: 'Data/Table', component: 'wcp-table', tags: ['autodocs'],
  args: { ...options, state: 'ready' },
  argTypes: { state: { control: 'select', options: ['ready', 'empty', 'loading'] } },
  parameters: { docs: { description: { component: 'Set columns to objects with key, label and optional sortable, and rows to an array of records. Use the caption slot and loading attribute. wcp-sort-change reports the active key and direction. This example combines local filtering, sorting and paging.' } } },
  render: args => {
    const records = args.state === 'empty' ? [] : users.map(user => ({
      name: local(args, user.name, user.fa), role: local(args, user.role, user.faRole),
    }))
    let query = ''
    let sort
    const collator = new Intl.Collator(args.lang)
    function refresh(container, resetPage = false) {
      const table = container.querySelector('wcp-table')
      const pages = container.querySelector('wcp-paginator')
      const filtered = records.filter(row => row.name.toLowerCase().includes(query.trim().toLowerCase()))
      if (sort) filtered.sort((a, b) =>
        collator.compare(a[sort.key], b[sort.key]) * (sort.direction === 'ascending' ? 1 : -1))
      pages.total = filtered.length
      if (resetPage) pages.page = 1
      const start = (pages.page - 1) * pages.pageSize
      table.rows = filtered.slice(start, start + pages.pageSize)
    }
    return frame(args, html`
      <section
        @wcp-query=${event => { query = event.detail.value; refresh(event.currentTarget, true) }}
        @wcp-select=${event => { query = event.detail.value; refresh(event.currentTarget, true) }}
        @wcp-page-change=${event => refresh(event.currentTarget)}
        @wcp-sort-change=${event => { sort = event.detail; refresh(event.currentTarget, true) }}>
        <wcp-auto-complete lang=${args.lang} .items=${records.map(row => row.name)}>
          ${local(args, 'Find a user', 'جست‌وجوی کاربر')}
        </wcp-auto-complete>
        <wcp-table lang=${args.lang} ?loading=${args.state === 'loading'}
          .columns=${[
            { key: 'name', label: local(args, 'Name', 'نام'), sortable: true },
            { key: 'role', label: local(args, 'Role', 'نقش'), sortable: true },
          ]}
          .rows=${records.slice(0, 2)}>
          <span slot="caption">${local(args, 'Users', 'کاربران')}</span>
        </wcp-table>
        <wcp-paginator lang=${args.lang} total=${records.length} page-size="2" .pageSizes=${[2, 3, 5]}></wcp-paginator>
      </section>
    `)
  },
}
export const Users = {}
export const Empty = { args: { state: 'empty' } }
export const Loading = { args: { state: 'loading' } }
export const PersianDark = { args: persian }
