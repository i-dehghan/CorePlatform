import { expect, test } from '@playwright/test'
import axe from 'axe-core'

function story(page, id) {
  return page.goto('/iframe.html?id=' + id + '&viewMode=story')
}

test('Select validates the empty choice and submits a selected value', async ({ page }) => {
  await story(page, 'forms-select--default')
  const select = page.getByRole('combobox', { name: 'Role' })
  const submit = page.getByRole('button', { name: 'Submit' })
  await submit.click()
  await expect(select).toBeFocused()
  await expect(page.locator('output')).toBeEmpty()
  await select.selectOption('member')
  await submit.click()
  await expect(page.locator('output')).toHaveText('member')
  await story(page, 'forms-select--disabled')
  await expect(page.getByRole('combobox', { name: 'Role' })).toBeDisabled()
})

test('Checkbox toggles with Space and submits only while checked', async ({ page }) => {
  await story(page, 'forms-checkbox--default')
  const checkbox = page.getByRole('checkbox', { name: 'Enable notifications' })
  await expect(checkbox).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(checkbox).toBeFocused()
  await page.keyboard.press('Space')
  await expect(checkbox).toBeChecked()
  const submit = page.getByRole('button', { name: 'Submit' })
  await submit.click()
  await expect(page.locator('output')).toHaveText('yes')
  await checkbox.uncheck()
  await submit.click()
  await expect(page.locator('output')).toBeEmpty()
})

test('Dialog returns focus on Escape and reports the selected action', async ({ page }) => {
  await story(page, 'overlay-dialog--default')
  const opener = page.getByRole('button', { name: 'Open dialog' })
  const component = page.locator('wcp-dialog')
  await expect(opener).toBeVisible()
  await page.keyboard.press('Tab')
  await expect(opener).toBeFocused()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog', { name: 'Confirm changes' })
  await expect(dialog).toBeVisible()
  await expect(component.getByRole('button', { name: 'Cancel' })).toBeFocused()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
  await opener.click()
  await component.getByRole('button', { name: 'Save' }).click()
  await expect(dialog).toBeHidden()
  await expect(page.locator('output')).toHaveText('save')
  await expect(opener).toBeFocused()
})

for (const [id, tag] of [
  ['forms-select', 'wcp-select'],
  ['forms-checkbox', 'wcp-checkbox'],
  ['overlay-dialog', 'dialog'],
]) {
  test(id + ' Persian dark passes axe and visual comparison', async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 600 })
    await story(page, id + '--persian-dark')
    if (id === 'overlay-dialog') {
      await page.getByRole('button', { name: 'باز کردن پنجره' }).click()
    }
    const component = page.locator(tag)
    await expect(component).toBeVisible()
    await expect(component).toHaveCSS('direction', 'rtl')
    await page.addScriptTag({ content: axe.source })
    const violations = await page.evaluate(async selector =>
      (await window.axe.run(selector)).violations.map(({ id }) => id), tag === 'dialog' ? 'wcp-dialog' : tag)
    expect(violations).toEqual([])
    await expect(component).toHaveScreenshot(id + '-rtl-dark.png')
  })
}
