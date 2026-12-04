import { expect, test } from '@playwright/test'
import { readFileSync } from 'node:fs'
import axe from 'axe-core'

const coverage = JSON.parse(readFileSync(new URL('./remaining-catalog.json', import.meta.url)))
const idFor = title => title.toLowerCase().replaceAll(/[^a-z0-9]+/g, '-')

function story(page, id) {
  return page.goto('/iframe.html?id=' + id + '&viewMode=story')
}

test('all 55 catalog items are indexed in both languages and have Docs', async ({ request }) => {
  const response = await request.get('/index.json')
  expect(response.ok()).toBeTruthy()
  const { entries } = await response.json()
  expect(coverage).toHaveLength(55)
  expect(new Set(coverage.map(item => item.tag)).size).toBe(55)
  for (const { title } of coverage) {
    const id = idFor(title)
    expect(entries[id + '--default']?.type).toBe('story')
    expect(entries[id + '--persian-dark']?.type).toBe('story')
    expect(entries[id + '--docs']?.type).toBe('docs')
  }
})

test('the standalone browser package registers all 55 catalog items', async ({ page }) => {
  await page.goto('http://127.0.0.1:6175/examples/frontend/web-components/')
  await expect(page.getByRole('progressbar', { name: 'Upload progress' })).toBeVisible()
  const missing = await page.evaluate(tags =>
    tags.filter(tag => !customElements.get(tag)), coverage.map(item => item.tag))
  expect(missing).toEqual([])
})

for (const { title, tag } of coverage) {
  test(title + ' upgrades and renders in a narrow RTL dark layout', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.setViewportSize({ width: 360, height: 680 })
    await story(page, idFor(title) + '--persian-dark')
    const component = page.locator(tag)
    await expect(component).toBeAttached()
    await expect.poll(() => component.evaluate(element => Boolean(element.shadowRoot))).toBe(true)
    await expect(component).toHaveCSS('direction', 'rtl')
    await expect(page.getByRole('main')).toHaveAttribute('data-theme', 'dark')
    expect(errors).toEqual([])
  })
}

test('dependent select, mask, tags and rating change real controls', async ({ page }) => {
  await story(page, 'forms-cascade-select--default')
  await page.getByRole('combobox', { name: 'Group' }).selectOption('south')
  await expect(page.getByRole('combobox', { name: 'Branch' })).toHaveValue('b')
  await story(page, 'forms-input-mask--default')
  await page.getByRole('textbox').fill('a123456')
  await expect(page.getByRole('textbox')).toHaveValue('123-456')
  await story(page, 'forms-input-tags--default')
  const tag = page.getByRole('textbox')
  await tag.fill('engineering')
  await tag.press('Enter')
  await expect(page.locator('main > output')).toHaveText('engineering')
  await page.getByRole('button', { name: 'Remove engineering' }).click()
  await expect(page.locator('main > output')).toBeEmpty()
  await story(page, 'forms-rating--default')
  const radio = page.getByRole('radio', { name: /4/ })
  await radio.check()
  await expect(page.locator('wcp-rating')).toHaveAttribute('value', '4')
})

test('tree selection, branch visibility, reordering and virtual scroll work', async ({ page }) => {
  await story(page, 'forms-tree-select--default')
  await page.getByText('Choose a team').click()
  await page.getByRole('radio', { name: 'Platform' }).check()
  await expect(page.locator('main > output')).toHaveText('platform')
  await story(page, 'data-tree-table--default')
  const branch = page.getByRole('button', { name: 'Workspace' })
  await expect(page.getByRole('rowheader', { name: 'API' })).toBeHidden()
  await branch.click()
  await expect(page.getByRole('rowheader', { name: 'API' })).toBeVisible()
  await branch.click()
  await expect(page.getByRole('rowheader', { name: 'API' })).toBeHidden()
  await story(page, 'data-order-list--default')
  await page.getByRole('button', { name: 'Move down' }).click()
  await expect(page.locator('main > output')).toHaveText('build, plan, review')
  await story(page, 'data-virtual-scroller--default')
  await expect(page.getByText('Record 1', { exact: true })).toBeVisible()
  expect(await page.getByRole('listitem').count()).toBeLessThan(20)
  await page.getByRole('region', { name: 'Scrollable list' }).evaluate(element => { element.scrollTop = 3200 })
  await expect(page.getByText('Record 101', { exact: true })).toBeVisible()
  await expect(page.getByText('Record 1', { exact: true })).toHaveCount(0)
})

test('panel split, step navigation, and transfers emit usable state', async ({ page }) => {
  await story(page, 'panel-splitter--default')
  await page.getByRole('slider').press('ArrowRight')
  await expect(page.locator('wcp-splitter')).toHaveAttribute('value', '51')
  await story(page, 'panel-stepper--default')
  await page.getByRole('button', { name: 'Next step' }).click()
  await expect(page.getByText('Review permissions')).toBeVisible()
  await expect(page.getByText('Enter profile details')).toBeHidden()
  await story(page, 'data-pick-list--default')
  await page.getByRole('listbox', { name: 'Available' }).selectOption('design')
  await page.getByRole('button', { name: 'Add selected' }).click()
  await expect(page.getByRole('listbox', { name: 'Assigned' }).locator('option')).toHaveText('Design')
  await expect(page.locator('main > output')).toHaveText('design')
})

test('popup actions, command menu, and dynamic dialog respond to real input', async ({ page }) => {
  await story(page, 'buttons-split-button--default')
  await page.getByRole('button', { name: 'Export' }).click()
  await expect(page.locator('main > output')).toHaveText('primary')
  await page.getByRole('button', { name: 'Formats' }).click()
  await page.getByRole('button', { name: 'CSV' }).click()
  await expect(page.locator('main > output')).toHaveText('csv')
  await story(page, 'overlay-confirm-popup--default')
  await page.getByRole('button', { name: 'Review action' }).click()
  await page.getByRole('button', { name: 'Confirm', exact: true }).click()
  await expect(page.locator('main > output')).toHaveText('true')
  await story(page, 'navigation-command-menu--default')
  const command = page.getByRole('searchbox')
  await command.fill('export')
  await command.press('ArrowDown')
  await expect(page.getByRole('button', { name: 'Export CSV' })).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('main > output')).toHaveText('export')
  await story(page, 'overlay-dynamic-dialog--default')
  await page.getByRole('button', { name: 'Open details' }).click()
  await expect(page.getByRole('dialog', { name: 'Service details' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('button', { name: 'Open details' })).toBeFocused()
})

test('media controls and multipart upload work against a local test response', async ({ page }) => {
  await story(page, 'media-carousel--default')
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.getByText('Review started')).toBeVisible()
  await story(page, 'media-gallery--default')
  await page.getByRole('button', { name: 'Card', exact: true }).click()
  await expect(page.getByRole('img', { name: 'Overview card' })).toBeVisible()
  await story(page, 'media-compare--default')
  await page.getByRole('slider').press('ArrowRight')
  await expect(page.locator('wcp-compare')).toHaveAttribute('value', '51')
  await story(page, 'file-file-upload--default')
  await page.locator('input[type=file]').setInputFiles({
    name: 'sample.txt', mimeType: 'text/plain', buffer: Buffer.from('upload sample'),
  })
  await expect(page.locator('wcp-file-upload output')).toHaveText('sample.txt')
  await page.route('**/test-upload', async route => {
    expect(route.request().method()).toBe('POST')
    expect(route.request().headers()['content-type']).toContain('multipart/form-data; boundary=')
    expect(route.request().postData()).toContain('upload sample')
    await route.fulfill({ status: 201 })
  })
  const status = await page.locator('wcp-file-upload').evaluate(async element => (await element.upload('/test-upload')).status)
  expect(status).toBe(201)
})

test('binding, focus trapping, and safe command dispatch preserve DOM semantics', async ({ page }) => {
  await story(page, 'utilities-bind--default')
  await expect(page.getByRole('textbox', { name: 'Search projects' })).toBeVisible()
  await page.locator('wcp-bind').evaluate(element => element.setAttribute('value', 'New label'))
  await expect(page.getByRole('textbox', { name: 'New label' })).toBeVisible()
  await story(page, 'utilities-focus-trap--default')
  await page.getByRole('button', { name: 'Last action' }).focus()
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'First action' })).toBeFocused()
  await story(page, 'utilities-block-ui--default')
  await page.getByRole('button', { name: 'Toggle busy' }).click()
  await expect(page.locator('wcp-block-ui section')).toHaveAttribute('inert', '')
  await page.getByRole('button', { name: 'Toggle busy' }).click()
  await expect(page.locator('wcp-block-ui section')).not.toHaveAttribute('inert')
  await story(page, 'utilities-terminal--default')
  await page.getByRole('textbox', { name: 'Command' }).fill('help')
  await page.getByRole('button', { name: 'Run' }).click()
  await expect(page.getByRole('log')).toContainText('help, status')
})

for (const id of [
  'forms-rating', 'forms-input-mask', 'data-tree-table', 'panel-stepper',
  'navigation-command-menu', 'media-gallery', 'file-file-upload', 'utilities-focus-trap',
]) {
  test(id + ' Persian default passes the axe audit', async ({ page }) => {
    await story(page, id + '--persian-dark')
    await expect(page.getByRole('main')).toBeVisible()
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async () =>
      (await window.axe.run('main')).violations.map(({ id }) => id))
    expect(violations).toEqual([])
  })
}
