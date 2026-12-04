import { copyFile, mkdir } from 'node:fs/promises'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const source = new URL('../../../dist/web-components/', import.meta.url)
const webRoot = process.argv[2]
  ? pathToFileURL(resolve(process.argv[2]) + '/')
  : new URL('./wwwroot/', import.meta.url)
const destination = new URL('wcp/', webRoot)

await mkdir(destination, { recursive: true })
await Promise.all(['auto-complete.js', 'theme.css'].map(file =>
  copyFile(new URL(file, source), new URL(file, destination)),
))

if (process.argv[2]) {
  await copyFile(new URL('./wwwroot/interop.js', import.meta.url), new URL('interop.js', webRoot))
}
