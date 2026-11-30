import '@angular/compiler'
import { Component, CUSTOM_ELEMENTS_SCHEMA, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import '@webnegah/web-components'
import '@webnegah/web-components/theme.css'

class Example {
  users = ['Aria', 'Dana', 'Nima']
  selected = signal('')
}

Component({
  selector: 'wcp-angular-example',
  standalone: true,
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: `
    <main>
      <h1>Angular</h1>
      <wcp-auto-complete [items]="users" (wcp-select)="selected.set($event.detail.value)">
        Find a user
      </wcp-auto-complete>
      <output aria-label="Selected user">{{ selected() }}</output>
    </main>
  `,
})(Example)

bootstrapApplication(Example).catch(error => { throw error })
