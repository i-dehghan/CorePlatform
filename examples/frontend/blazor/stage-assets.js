import { copyFile, mkdir } from 'node:fs/promises'

const source = new URL('../../../dist/web-components/', import.meta.url)
const destination = new URL('./wwwroot/wcp/', import.meta.url)

await mkdir(destination, { recursive: true })
await Promise.all(['auto-complete.js', 'theme.css'].map(file =>
  copyFile(new URL(file, source), new URL(file, destination)),
))
