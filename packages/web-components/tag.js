import { Badge } from './badge.js'

export class Tag extends Badge {
  constructor() {
    super()
    const style = document.createElement('style')
    style.textContent = 'span { border-radius: var(--wcp-radius-sm, .25rem); border: 1px solid currentColor }'
    this.shadowRoot.append(style)
  }
}
customElements.define('wcp-tag', Tag)
