import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import '@webnegah/web-components'

@Component({
  selector: 'wcp-angular-aot-example',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main>
      <h1>Angular AOT</h1>
      <wcp-auto-complete [items]="users" (wcp-select)="choose($event)">
        Find a user
      </wcp-auto-complete>
      <output aria-label="Selected user">{{ selected() }}</output>
    </main>
  `,
})
class Example {
  readonly users = ['Aria', 'Dana', 'Nima']
  readonly selected = signal('')

  choose(event: Event): void {
    if (event instanceof CustomEvent && typeof event.detail?.value === 'string') {
      this.selected.set(event.detail.value)
    }
  }
}

bootstrapApplication(Example).catch(error => { throw error })
