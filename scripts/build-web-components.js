import { copyFile, mkdir, readdir } from 'node:fs/promises'

const source = new URL('../packages/web-components/', import.meta.url)
const tokens = new URL('../packages/design-tokens/', import.meta.url)
const output = new URL('../dist/web-components/', import.meta.url)
await mkdir(output, { recursive: true })
const files = (await readdir(source)).filter(name => name.endsWith('.js'))
await Promise.all([
  ...[...files, 'package.json', 'README.md'].map(name =>
    copyFile(new URL(name, source), new URL(name, output))),
  copyFile(new URL('components.css', tokens), new URL('theme.css', output)),
  copyFile(new URL('status.css', tokens), new URL('status.css', output)),
])
