import { expect, test } from '@playwright/test'
import axe from 'axe-core'

const states = [
  ['operational', 'Operational'],
  ['loading', 'Checking status…'],
  ['unavailable', 'Unavailable'],
  ['persian-dark', 'فعال'],
  ['state-change', 'Unavailable'],
]

for (const [story, status] of states) {
  test(story, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await page.goto('/iframe.html?id=operations-service-status--' + story + '&viewMode=story')
    const element = page.locator('wcp-service-status')
    await expect(element.getByRole('status')).toHaveText(status)
    if (story === 'persian-dark') {
      await expect(element).toHaveAttribute('dir', 'rtl')
      await expect(element.locator('article')).toHaveCSS('background-color', 'rgb(24, 36, 54)')
    }
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run('wcp-service-status')
      return result.violations.map(({ id }) => id)
    })
    expect(violations).toEqual([])
  })
}

for (const [story, width] of [['operational', 768], ['persian-dark', 320]]) {
  test(`visual baseline: ${story}`, async ({ page }) => {
    await page.setViewportSize({ width, height: 600 })
    await page.goto('/iframe.html?id=operations-service-status--' + story + '&viewMode=story')
    const element = page.locator('wcp-service-status')
    await expect(element.getByRole('status')).toHaveText(
      story === 'operational' ? 'Operational' : 'فعال',
    )
    await expect(element).toHaveScreenshot(story + '.png')
  })
}
