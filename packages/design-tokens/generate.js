import { readFile, writeFile } from 'node:fs/promises'

const directory = new URL('./', import.meta.url)
const tokens = JSON.parse(await readFile(new URL('tokens.json', directory), 'utf8'))
const { foundation, themes } = tokens
const light = { ...foundation, ...themes.light }
const dark = themes.dark
const notice = 'Generated from tokens.json by generate.js.'

function cssBlock(selector, values) {
  const lines = Object.entries(values).map(([name, value]) => `  --wcp-${name}: ${value};`)
  return `${selector} {\n${lines.join('\n')}\n}`
}

function scssMap(name, values) {
  const lines = Object.entries(values).map(([token, value]) => `  "${token}": ${value.includes(',') ? `(${value})` : value},`)
  return `$${name}: (\n${lines.join('\n')}\n);`
}

const serialized = JSON.stringify(tokens, null, 2)
const outputs = {
  'components.css': `/* ${notice} */\n${cssBlock(':root', light)}\n\n${cssBlock("[data-theme='dark']", dark)}\n`,
  'tokens.scss': `// ${notice}\n${scssMap('wcp-light', light)}\n\n${scssMap('wcp-dark', { ...light, ...dark })}\n`,
  'tokens.js': `// ${notice}\nexport const tokens = ${serialized}\n`,
  'tokens.ts': `// ${notice}\nexport const tokens = ${serialized} as const\n`,
}
const check = process.argv.includes('--check')
for (const [name, expected] of Object.entries(outputs)) {
  const path = new URL(name, directory)
  if (!check) {
    await writeFile(path, expected)
  } else if (await readFile(path, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
  }) !== expected) {
    console.error('Regenerate ' + name + ' with npm run build:tokens')
    process.exitCode = 1
  }
}
