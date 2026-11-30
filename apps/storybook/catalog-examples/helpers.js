import { html } from 'lit'
import { frame, local, options, persian } from '../priority-story-shell.js'

export { html, local, persian }

export function catalogStory(description, render) {
  return {
    args: options,
    argTypes: { theme: { control: 'select', options: ['light','dark'] } },
    parameters: { docs: { description: { component: description } } },
    render: (args, context) => frame(args, render(args, context)),
  }
}

export function textField(args, id, input, en = 'Reference', fa = 'شناسه') {
  return html`<label slot="label" for=${id}>${local(args, en, fa)}</label>${input}`
}

export function output(event, value) {
  event.currentTarget.nextElementSibling.textContent = String(value)
}
