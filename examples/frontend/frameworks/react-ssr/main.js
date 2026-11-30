import { createElement } from 'react'
import { hydrateRoot } from 'react-dom/client'
import '@webnegah/web-components/theme.css'
import { Example } from './Example.js'

const register = () => import('@webnegah/web-components/auto-complete.js')

hydrateRoot(document.querySelector('#app'), createElement(Example, { register }), {
  onRecoverableError(error) {
    console.error('Hydration error:', error)
  },
})
