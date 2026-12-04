import { mount } from 'svelte'
import '@webnegah/web-components'
import '@webnegah/web-components/theme.css'
import Example from './Example.svelte'

mount(Example, { target: document.querySelector('#app') })
