import { expect, test } from '@playwright/test'

test('renders the Custom Element without browser scripts', async ({ browser, request, baseURL }) => {
  const response = await request.get('/')
  expect(response.ok()).toBe(true)
  expect(await response.text()).toMatch(/<wcp-auto-complete[^>]*>Find a user<\/wcp-auto-complete>/)
  const context = await browser.newContext({ javaScriptEnabled: false })
  try {
    const page = await context.newPage()
    await page.goto(baseURL)
    await expect(page.getByRole('heading', { name: 'Blazor' })).toBeVisible()
    await expect(page.locator('wcp-auto-complete')).toHaveText('Find a user')
  } finally {
    await context.close()
  }
})

test('passes keyboard selections into the interactive .NET component', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })

  await page.goto('/')
  const search = page.getByRole('combobox', { name: 'Find a user' })
  for (const user of ['Dana', 'Nima']) {
    await search.fill(user.slice(0, 2))
    await expect(page.getByRole('option', { name: user })).toBeVisible()
    await search.press('ArrowDown')
    await search.press('Enter')
    await expect(page.getByLabel('Selected user')).toHaveText(user)
  }
  expect(errors).toEqual([])
})
