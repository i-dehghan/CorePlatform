import { Dialog } from './dialog.js'

export class Drawer extends Dialog {
  constructor() {
    super()
    const style = document.createElement('style')
    style.textContent = `
      dialog {
        inset-block: 0; inset-inline: auto 0; margin: 0;
        block-size: 100dvh; max-block-size: none;
        inline-size: min(28rem, 92vw); border-radius: 0;
      }
      :host([side="start"]) dialog { inset-inline: 0 auto }
    `
    this.shadowRoot.append(style)
  }
}
customElements.define('wcp-drawer', Drawer)
