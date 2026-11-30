import { createElement as h, useEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@webnegah/web-components'
import '@webnegah/web-components/theme.css'

const users = ['Aria', 'Dana', 'Nima']
function Example() {
  const search = useRef(null)
  const [selected, setSelected] = useState('')
  useEffect(() => {
    const element = search.current
    element.items = users
    const choose = event => setSelected(event.detail.value)
    element.addEventListener('wcp-select', choose)
    return () => element.removeEventListener('wcp-select', choose)
  }, [])

  return h('main', null,
    h('h1', null, 'React'),
    h('wcp-auto-complete', { ref: search }, 'Find a user'),
    h('output', { 'aria-label': 'Selected user' }, selected),
  )
}

createRoot(document.querySelector('#app')).render(h(Example))
