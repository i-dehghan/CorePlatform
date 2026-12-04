'use client'

import { useEffect, useRef, useState } from 'react'

export default function UserSearch({ users }) {
  const host = useRef(null)
  const [selected, setSelected] = useState('')
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const element = host.current
    const stop = new AbortController()

    import('@webnegah/web-components/auto-complete').then(() => {
      if (stop.signal.aborted) return
      element.items = users
      element.addEventListener('wcp-select', event => setSelected(event.detail.value), {
        signal: stop.signal,
      })
    }).catch(() => {
      if (!stop.signal.aborted) setFailed(true)
    })

    return () => stop.abort()
  }, [users])

  return (
    <>
      <wcp-auto-complete ref={host}>Find a user</wcp-auto-complete>
      <output aria-label="Selected user">{selected}</output>
      {failed && <p role="alert">Search could not be loaded.</p>}
    </>
  )
}
