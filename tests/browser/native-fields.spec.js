import { expect, test } from '@playwright/test'
import axe from 'axe-core'

const cases = [
  {
    id: 'textarea', tag: 'wcp-textarea', expected: 'First line\nSecond line',
    async change(page) {
      await page.getByRole('textbox', { name: 'Notes' }).fill(this.expected)
    },
  },
  {
    id: 'date-picker', tag: 'wcp-date-picker', expected: '2026-01-14',
    async change(page) {
      const input = page.getByLabel('Start date')
      await input.fill('2025-12-31')
      await page.getByRole('button', { name: 'Submit' }).click()
      await expect(page.locator('output')).toBeEmpty()
      await input.fill(this.expected)
    },
  },
  {
    id: 'input-number', tag: 'wcp-input-number', expected: '24',
    async change(page) {
      const input = page.getByRole('spinbutton', { name: 'Seats' })
      await input.fill('51')
      await page.getByRole('button', { name: 'Submit' }).click()
      await expect(page.locator('output')).toBeEmpty()
      await input.fill(this.expected)
    },
  },
  {
    id: 'slider', tag: 'wcp-slider', expected: '45',
    async change(page) {
      const slider = page.getByRole('slider', { name: 'Volume' })
      await slider.focus()
      await page.keyboard.press('ArrowRight')
    },
  },
  {
    id: 'radio-button', tag: 'fieldset', expected: 'sms',
    async change(page) {
      await page.getByRole('radio', { name: 'Email' }).focus()
      await page.keyboard.press('ArrowRight')
      await expect(page.getByRole('radio', { name: 'SMS' })).toBeChecked()
    },
  },
  {
    id: 'input-color', tag: 'wcp-input-color', expected: '#225577',
    async change(page) {
      await page.getByLabel('Brand color').fill(this.expected)
    },
  },
  {
    id: 'toggle-switch', tag: 'wcp-toggle-switch', expected: 'enabled',
    async change(page) {
      const control = page.getByRole('switch', { name: 'Enable notifications' })
      await control.focus()
      await page.keyboard.press('Space')
      await expect(control).toBeChecked()
    },
  },
  {
    id: 'fieldset', section: 'panel', tag: 'wcp-fieldset', expected: 'team@example.invalid',
    async change(page) {
      const group = page.getByRole('group', { name: 'Contact settings' })
      await group.getByRole('textbox', { name: 'Email' }).fill(this.expected)
    },
  },
]

for (const example of cases) {
  test(example.id + ' retains native form behavior', async ({ page }) => {
    await page.goto('/iframe.html?id=' + (example.section ?? 'forms') + '-' + example.id + '--default&viewMode=story')
    await example.change(page)
    await page.getByRole('button', { name: 'Submit' }).click()
    await expect(page.locator('output')).toHaveText(example.expected)
  })

  test(example.id + ' passes RTL dark visual and axe checks', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await page.goto('/iframe.html?id=' + (example.section ?? 'forms') + '-' + example.id + '--persian-dark&viewMode=story')
    const component = page.locator(example.tag)
    await expect(component).toBeVisible()
    await expect(component).toHaveCSS('direction', 'rtl')
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async scope =>
      (await window.axe.run(scope)).violations.map(({ id }) => id), example.tag)
    expect(violations).toEqual([])
    await expect(component).toHaveScreenshot(example.id + '-rtl-dark.png')
  })
}
