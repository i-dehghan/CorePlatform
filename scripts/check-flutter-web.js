import assert from 'node:assert/strict'
import { chromium } from 'playwright'

const url = process.argv[2]
if (!url) throw new TypeError('Pass the URL of the compiled Flutter Web sample')
const browser = await chromium.launch({ channel: 'chrome' })
try {
  const page = await browser.newPage()
  await page.goto(url)
  const host = page.locator('wcp-progress-bar')
  const bar = host.locator('progress')
  await bar.waitFor({ state: 'visible', timeout: 30000 })
  assert.equal(await host.textContent(), 'Upload progress')
  assert.equal(await bar.evaluate(element => element.value), 45)
  console.log('Flutter Web: custom progress element rendered with value 45')
} finally {
  await browser.close()
}
