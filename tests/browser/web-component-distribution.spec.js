import { expect, test } from '@playwright/test'
import axe from 'axe-core'

test('plain HTML loads the distribution without Storybook or an application framework', async ({ page }) => {
  await page.goto('http://127.0.0.1:6175/examples/frontend/web-components/')
  const navigation = page.getByRole('navigation', { name: 'Breadcrumb' })
  await expect(navigation.getByText('Upload')).toHaveAttribute('aria-current', 'page')
  await expect(page.getByRole('separator')).toBeVisible()
  const bar = page.getByRole('progressbar', { name: 'Upload progress' })
  await expect(bar).toHaveAttribute('value', '45')
  await page.locator('wcp-progress-bar').evaluate(element => element.setAttribute('value', '80'))
  await expect(bar).toHaveAttribute('value', '80')
  await expect(page.locator('wcp-progress-bar')).toHaveCSS('color', 'rgb(24, 36, 54)')
})

test('indeterminate progress has a label and no explicit value', async ({ page }) => {
  await page.goto('/iframe.html?id=feedback-progress-bar--indeterminate&viewMode=story')
  const bar = page.getByRole('progressbar', { name: 'Upload progress' })
  await expect(bar).toBeVisible()
  await expect(bar).not.toHaveAttribute('value')
})

for (const [id, selector] of [
  ['navigation-breadcrumb', 'nav'],
  ['panel-divider', 'wcp-divider'],
  ['feedback-progress-bar', 'wcp-progress-bar'],
]) {
  test(id + ' Persian dark passes axe and visual comparison', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await page.goto('/iframe.html?id=' + id + '--persian-dark&viewMode=story')
    const component = page.locator(selector)
    await expect(component).toBeVisible()
    await expect(component).toHaveCSS('direction', 'rtl')
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async scope =>
      (await window.axe.run(scope)).violations.map(({ id }) => id), selector)
    expect(violations).toEqual([])
    await expect(component).toHaveScreenshot(id + '-rtl-dark.png')
  })
}
