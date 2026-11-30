import { createElement as h, useEffect, useRef, useState } from 'react'

const users = ['Aria', 'Dana', 'Nima']

export function Example({ register }) {
  const search = useRef(null)
  const [selected, setSelected] = useState('')
  const [registrationFailed, setRegistrationFailed] = useState(false)

  useEffect(() => {
    const stop = new AbortController()
    const element = search.current
    register().then(() => {
      if (stop.signal.aborted) return
      element.items = users
      element.addEventListener('wcp-select', event => setSelected(event.detail.value), {
        signal: stop.signal,
      })
    }).catch(() => {
      if (!stop.signal.aborted) setRegistrationFailed(true)
    })
    return () => stop.abort()
  }, [register])

  return h('main', null,
    h('h1', null, 'React SSR'),
    h('wcp-auto-complete', { ref: search }, 'Find a user'),
    h('output', { 'aria-label': 'Selected user' }, selected),
    registrationFailed && h('p', { role: 'alert' }, 'Search could not be loaded.'),
  )
}
