import { expect, test } from '@playwright/test'

test('runs .NET in the browser and receives AutoComplete keyboard selections', async ({ page }) => {
  const errors = []
  page.on('pageerror', error => errors.push(error.message))
  page.on('console', message => {
    if (message.type() === 'error') errors.push(message.text())
  })
  const runtime = page.waitForResponse(response =>
    /\/_framework\/dotnet\.native[^/]*\.wasm$/.test(new URL(response.url()).pathname),
  )

  await page.goto('/')
  const runtimeResponse = await runtime
  expect(runtimeResponse.ok()).toBe(true)
  expect(runtimeResponse.headers()['content-type']).toBe('application/wasm')
  await expect(page.getByRole('heading', { name: 'Blazor WebAssembly' })).toBeVisible()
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
