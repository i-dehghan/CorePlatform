import { expect, test } from '@playwright/test'

const frameworks = [
  ['angular', 'Angular'],
  ['angular-aot', 'Angular AOT'],
  ['react', 'React'],
  ['react-ssr', 'React SSR'],
  ['svelte', 'Svelte'],
  ['vue', 'Vue'],
]

for (const [slug, name] of frameworks) {
  test(name + ' passes data into Web Components and handles native events', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && message.text().includes('Hydration error:')) {
        errors.push(message.text())
      }
    })
    await page.goto('/' + slug + '/')
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
    const search = page.getByRole('combobox', { name: 'Find a user' })
    await search.fill('da')
    await search.press('ArrowDown')
    await expect(page.getByRole('option', { name: 'Dana' })).toHaveAttribute('aria-selected', 'true')
    await search.press('Enter')
    await expect(page.getByLabel('Selected user')).toHaveText('Dana')
    expect(errors).toEqual([])
  })
}

test('React SSR serves markup with scripting disabled', async ({ browser, request, baseURL }) => {
  const response = await request.get('/react-ssr/')
  expect(response.ok()).toBeTruthy()
  expect(await response.text()).toContain('<wcp-auto-complete>Find a user</wcp-auto-complete>')

  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto(baseURL + '/react-ssr/')
    await expect(page.getByRole('heading', { name: 'React SSR', exact: true })).toBeVisible()
    await expect(page.locator('wcp-auto-complete')).toHaveText('Find a user')
  } finally {
    await context.close()
  }
})

test('hydration upgrades the same server-rendered element', async ({ page }) => {
  await page.addInitScript(() => {
    const observe = new MutationObserver(() => {
      const element = document.querySelector('wcp-auto-complete')
      if (!element) return
      window.initialAutoComplete = element
      observe.disconnect()
    })
    observe.observe(document, { childList: true, subtree: true })
  })
  await page.goto('/react-ssr/')
  await expect(page.getByRole('combobox', { name: 'Find a user' })).toBeVisible()
  expect(await page.evaluate(() =>
    window.initialAutoComplete === document.querySelector('wcp-auto-complete'))).toBe(true)
})
