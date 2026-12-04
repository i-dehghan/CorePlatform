import { expect, test } from '@playwright/test'
import axe from 'axe-core'

async function story(page, id) {
  await page.goto('/iframe.html?id=' + id + '&viewMode=story')
}

test('Tooltip opens on keyboard focus and Escape closes it', async ({ page }) => {
  await story(page, 'overlay-tooltip--default')
  const trigger = page.getByRole('button', { name: 'Export' })
  await trigger.focus()
  const tooltip = page.getByRole('tooltip')
  await expect(tooltip).toBeVisible()
  await expect(trigger).toHaveAccessibleDescription('Download a CSV file')
  await trigger.press('Escape')
  await expect(tooltip).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('Toggle Button updates aria-pressed and emits its new state', async ({ page }) => {
  await story(page, 'forms-toggle-button--default')
  const button = page.getByRole('button', { name: 'Pin' })
  await button.focus()
  await button.press('Space')
  await expect(button).toHaveAttribute('aria-pressed', 'true')
  await expect(page.locator('output')).toHaveText('true')
  await button.press('Enter')
  await expect(button).toHaveAttribute('aria-pressed', 'false')
})

test('Avatar and Tag expose a readable name and category in RTL', async ({ page }) => {
  await story(page, 'data-avatar--persian-dark')
  await expect(page.getByRole('img', { name: 'آریا نصیری' })).toHaveCSS('direction', 'rtl')
  await story(page, 'data-tag--persian-dark')
  await expect(page.locator('wcp-tag')).toHaveText('داخلی')
})

test('Skeleton and Progress Spinner support reduced motion and keep status visible', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await story(page, 'feedback-skeleton--circle')
  await expect(page.getByRole('status')).toHaveText('Loading profile…')
  await expect(page.locator('wcp-skeleton [part="shape"]')).toHaveCSS('animation-name', 'none')
  await story(page, 'feedback-progress-spinner--persian-dark')
  await expect(page.locator('wcp-progress-spinner')).toMatchAriaSnapshot('- status: در حال بارگذاری تنظیمات…')
  await expect(page.locator('wcp-progress-spinner [part="spinner"]')).toHaveCSS('animation-name', 'none')
  await page.addScriptTag({ content: axe.source })
  const violations = await page.evaluate(async () =>
    (await window.axe.run('main')).violations.map(({ id }) => id))
  expect(violations).toEqual([])
})
