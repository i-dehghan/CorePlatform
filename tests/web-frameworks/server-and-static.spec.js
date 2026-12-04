import { expect, test } from '@playwright/test'

const examples = [
  { name: 'Next.js', url: 'http://127.0.0.1:6207/' },
  { name: 'Astro', url: 'http://127.0.0.1:6208/' },
  { name: 'Nuxt', url: 'http://127.0.0.1:6209/' },
]

for (const { name, url } of examples) {
  test(name + ' serves initial HTML without browser scripts', async ({ browser, request }) => {
    const response = await request.get(url)
    expect(response.ok()).toBe(true)
    expect(await response.text()).toContain('<wcp-auto-complete>Find a user</wcp-auto-complete>')
    const noScripts = await browser.newContext({ javaScriptEnabled: false })
    try {
      const page = await noScripts.newPage()
      await page.goto(url)
      await expect(page.getByRole('heading', { name, exact: true })).toBeVisible()
      await expect(page.locator('wcp-auto-complete')).toHaveText('Find a user')
    } finally {
      await noScripts.close()
    }
  })

  test(name + ' activates the original element and handles its selection event', async ({ page }) => {
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('console', message => {
      if (message.type() === 'error' && /hydrat|react error/i.test(message.text())) errors.push(message.text())
    })
    await page.addInitScript(() => {
      const observer = new MutationObserver(() => {
        const original = document.querySelector('wcp-auto-complete')
        if (!original) return
        window.originalAutoComplete = original
        observer.disconnect()
      })
      observer.observe(document, { childList: true, subtree: true })
    })

    await page.goto(url)
    const search = page.getByRole('combobox', { name: 'Find a user' })
    await search.fill('da')
    await search.press('ArrowDown')
    await search.press('Enter')
    await expect(page.getByLabel('Selected user')).toHaveText('Dana')
    expect(await page.evaluate(() =>
      window.originalAutoComplete === document.querySelector('wcp-auto-complete'))).toBe(true)
    expect(errors).toEqual([])
  })
}
