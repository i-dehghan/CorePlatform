import { expect, test } from '@playwright/test'
import axe from 'axe-core'

function story(page, id) {
  return page.goto('/iframe.html?id=' + id + '&viewMode=story')
}

test('native Button submits with the keyboard and respects disabled', async ({ page }) => {
  await story(page, 'forms-button--primary')
  const button = page.getByRole('button', { name: 'Save' })
  await expect(button).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(button).toBeFocused()
  await page.keyboard.press('Enter')
  await expect(page.locator('output')).toHaveText('Submitted')
  await story(page, 'forms-button--disabled')
  await expect(page.getByRole('button', { name: 'Save' })).toBeDisabled()
})

test('Text Field retains label, hint, native validation and form data', async ({ page }) => {
  await story(page, 'forms-text-field--required')
  const field = page.getByRole('textbox', { name: 'Email address' })
  await expect(field).toHaveAccessibleDescription('Enter your work email.')
  const submit = page.getByRole('button', { name: 'Validate' })
  await submit.click()
  await expect(field).toBeFocused()
  await expect(page.locator('output')).toBeEmpty()
  await field.fill('demo@example.invalid')
  await submit.click()
  await expect(page.locator('output')).toHaveText('demo@example.invalid')
})

test('Accordion toggles by keyboard and reports its state', async ({ page }) => {
  await story(page, 'data-accordion--collapsed')
  const accordion = page.locator('wcp-accordion')
  const summary = accordion.locator('summary')
  await expect(summary).toBeVisible()
  await accordion.evaluate(element => element.addEventListener('wcp-toggle', event => {
    element.dataset.toggled = String(event.detail.open)
  }))
  await page.keyboard.press('Tab')
  await expect(summary).toBeFocused()
  await page.keyboard.press('Space')
  await expect(accordion).toHaveAttribute('data-toggled', 'true')
  await expect(accordion.getByText('Members can view their own Tenant membership.')).toBeVisible()
  await page.keyboard.press('Enter')
  await expect(accordion).toHaveAttribute('data-toggled', 'false')
  await expect(accordion.getByText('Members can view their own Tenant membership.')).toBeHidden()
})

for (const [id, tag] of [
  ['forms-button', 'wcp-button'],
  ['forms-text-field', 'wcp-text-field'],
  ['data-accordion', 'wcp-accordion'],
]) {
  test(id + ' Persian dark passes axe and visual comparison', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await story(page, id + '--persian-dark')
    const component = page.locator(tag)
    await expect(component).toBeVisible()
    await expect(component).toHaveCSS('direction', 'rtl')
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async selector =>
      (await window.axe.run(selector)).violations.map(({ id }) => id), tag)
    expect(violations).toEqual([])
    await expect(component).toHaveScreenshot(tag + '-rtl-dark.png')
  })
}
