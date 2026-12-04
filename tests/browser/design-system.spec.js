import { expect, test } from '@playwright/test'
import axe from 'axe-core'

const stories = [
  ['data-badge--persian-dark', 'wcp-badge', 'منقضی شده'],
  ['data-card--persian-dark', 'wcp-card', 'نمای کلی Tenant'],
  ['feedback-alert--persian-dark', 'wcp-alert', 'دسترسی به این Tenant مجاز نیست.'],
]

for (const [story, tag, label] of stories) {
  test(story + ' renders in RTL and passes axe', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await page.goto('/iframe.html?id=' + story + '&viewMode=story')
    const component = page.locator(tag)
    await expect(component).toContainText(label)
    await expect(component).toHaveCSS('direction', 'rtl')
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async selector =>
      (await window.axe.run(selector)).violations.map(({ id }) => id), tag)
    expect(violations).toEqual([])
    await expect(component).toHaveScreenshot(tag + '-rtl-dark.png')
  })
}

test('Alert dismisses with the keyboard and emits a cancelable event', async ({ page }) => {
  await page.goto('/iframe.html?id=feedback-alert--dismissible&viewMode=story')
  const alert = page.locator('wcp-alert')
  const dismiss = alert.getByRole('button', { name: 'Dismiss' })
  await expect(dismiss).toBeVisible()
  await alert.evaluate(element => element.addEventListener('wcp-dismiss', event => {
    event.preventDefault()
    element.dataset.prevented = 'true'
  }, { once: true }))
  await page.keyboard.press('Tab')
  await expect(dismiss).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(alert).toHaveAttribute('data-prevented', 'true')
  await expect(alert).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(alert).toBeHidden()
})

test('Card preserves keyboard interaction for the slotted control', async ({ page }) => {
  await page.goto('/iframe.html?id=data-card--default&viewMode=story')
  const action = page.getByRole('button', { name: 'Review memberships' })
  await expect(action).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(action).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(action).toBeHidden()
})
