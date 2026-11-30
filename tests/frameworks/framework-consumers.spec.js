import { expect, test } from '@playwright/test'

const frameworks = [
  ['angular', 'Angular'],
  ['react', 'React'],
  ['svelte', 'Svelte'],
  ['vue', 'Vue'],
]

for (const [slug, name] of frameworks) {
  test(name + ' passes data into Web Components and handles native events', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.goto('/' + slug + '/')
    await expect(page.getByRole('heading', { name })).toBeVisible()
    const search = page.getByRole('combobox', { name: 'Find a user' })
    await search.fill('da')
    await search.press('ArrowDown')
    await expect(page.getByRole('option', { name: 'Dana' })).toHaveAttribute('aria-selected', 'true')
    await search.press('Enter')
    await expect(page.getByLabel('Selected user')).toHaveText('Dana')
    expect(errors).toEqual([])
  })
}
