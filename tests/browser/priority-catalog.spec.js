import { expect, test } from '@playwright/test'
import axe from 'axe-core'

async function story(page, id) {
  await page.goto('/iframe.html?id=' + id + '&viewMode=story')
}

test('AutoComplete presents live states and supports keyboard selection', async ({ page }) => {
  await story(page, 'forms-autocomplete--default')
  const input = page.getByRole('combobox', { name: 'Find a user' })
  await input.fill('none')
  await expect(page.getByText('No results.')).toBeVisible()
  await input.fill('ar')
  await input.press('ArrowDown')
  await expect(page.getByRole('option', { name: 'Aria' })).toHaveAttribute('aria-selected', 'true')
  await input.press('Enter')
  await expect(input).toHaveValue('Aria')
  await expect(page.locator('output')).toHaveText('Aria')
  await story(page, 'forms-autocomplete--loading')
  await page.getByRole('combobox').fill('a')
  await expect(page.getByText('Loading…')).toBeVisible()
})

test('Paginator enforces boundaries and emits page and size', async ({ page }) => {
  await story(page, 'data-paginator--default')
  await expect(page.getByRole('button', { name: 'Previous' })).toBeDisabled()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(page.locator('main > output')).toHaveText('{"page":2,"pageSize":10}')
  await page.getByRole('combobox', { name: 'Rows per page' }).selectOption('50')
  await expect(page.getByRole('button', { name: 'Next' })).toBeDisabled()
  await expect(page.locator('main > output')).toHaveText('{"page":1,"pageSize":50}')
})

test('User table sorts all records before paging and filters by name', async ({ page }) => {
  await story(page, 'data-table--users')
  const table = page.getByRole('table', { name: 'Users' })
  await expect(table.getByRole('cell', { name: 'Nima' })).toBeVisible()
  await table.getByRole('button', { name: 'Name' }).click()
  await expect(table.getByRole('columnheader', { name: 'Name' })).toHaveAttribute('aria-sort', 'ascending')
  await expect(table.getByRole('cell', { name: 'Dana' })).toBeVisible()
  await page.getByRole('button', { name: 'Next' }).click()
  await expect(table.getByRole('cell', { name: 'Nima' })).toBeVisible()
  await page.getByRole('combobox', { name: 'Find a user' }).fill('Yara')
  await expect(table.getByRole('cell', { name: 'Yara' })).toBeVisible()
  await expect(table.getByRole('cell', { name: 'Nima' })).toHaveCount(0)
  await story(page, 'data-table--empty')
  await expect(page.getByText('No rows.')).toBeVisible()
  await story(page, 'data-table--loading')
  await expect(page.getByRole('table')).toHaveAttribute('aria-busy', 'true')
})

test('Tabs switches selected panels with the keyboard', async ({ page }) => {
  await story(page, 'navigation-tabs--default')
  const profile = page.getByRole('tab', { name: 'Profile' })
  await expect(profile).toHaveAttribute('aria-selected', 'true')
  await profile.focus()
  await profile.press('ArrowRight')
  await expect(page.getByRole('tab', { name: 'Access' })).toBeFocused()
  await expect(page.getByRole('tabpanel', { name: 'Access' })).toHaveText('Assigned roles')
})

test('Toolbar preserves keyboard access to native actions', async ({ page }) => {
  await story(page, 'navigation-toolbar--default')
  const action = page.getByRole('button', { name: 'Export' })
  await action.focus()
  await action.press('Enter')
  await expect(page.locator('output')).toHaveText('Export')
})

test('Sidebar collapses and reopens using native disclosure', async ({ page }) => {
  await story(page, 'navigation-sidebar--expanded')
  const link = page.getByRole('link', { name: 'Users' })
  await expect(link).toBeVisible()
  const heading = page.locator('summary')
  await heading.focus()
  await heading.press('Enter')
  await expect(link).toBeHidden()
  await heading.press('Space')
  await expect(link).toBeVisible()
})

test('Menu supports keyboard navigation with standard links', async ({ page }) => {
  await story(page, 'navigation-menu--vertical')
  const settings = page.getByRole('link', { name: 'Settings' })
  await settings.focus()
  await settings.press('Enter')
  await expect(page).toHaveURL(/#settings$/)
})

test('Toast announces content and restores focus after dismissal', async ({ page }) => {
  await story(page, 'feedback-toast--default')
  const trigger = page.getByRole('button', { name: 'Show notification' })
  await trigger.click()
  await expect(page.getByRole('status')).toHaveText('Changes saved.')
  const dismiss = page.getByRole('button', { name: 'Dismiss' })
  await dismiss.focus()
  await dismiss.press('Enter')
  await expect(dismiss).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('ConfirmDialog distinguishes explicit confirmation and Escape', async ({ page }) => {
  await story(page, 'overlay-confirmdialog--default')
  const trigger = page.getByRole('button', { name: 'Review changes' })
  await trigger.click()
  await expect(page.getByRole('dialog', { name: 'Confirm' })).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.locator('output')).toHaveText('Cancelled')
  await trigger.click()
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect(page.locator('output')).toHaveText('Saved')
})

test('Drawer opens a named modal and returns focus on close', async ({ page }) => {
  await story(page, 'overlay-drawer--end')
  const trigger = page.getByRole('button', { name: 'Open details' })
  await trigger.click()
  const dialog = page.getByRole('dialog', { name: 'User details' })
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(trigger).toBeFocused()
})

test('InputPassword toggles visibility and preserves input value', async ({ page }) => {
  await story(page, 'forms-inputpassword--default')
  const password = page.getByLabel('Password', { exact: true })
  await password.fill('synthetic-example')
  await page.getByRole('button', { name: 'Show' }).click()
  await expect(password).toHaveAttribute('type', 'text')
  await page.getByRole('button', { name: 'Hide' }).click()
  await expect(password).toHaveAttribute('type', 'password')
  await expect(password).toHaveValue('synthetic-example')
})

test('InputOtp validates length and preserves leading zero', async ({ page }) => {
  await story(page, 'forms-inputotp--default')
  const input = page.getByRole('textbox', { name: 'One-time code' })
  const submit = page.getByRole('button', { name: 'Submit' })
  await input.fill('12')
  await submit.click()
  await expect(page.locator('output')).toBeEmpty()
  await input.fill('012345')
  await submit.click()
  await expect(page.locator('output')).toHaveText('012345')
})

test('MultiSelect submits all selected values', async ({ page }) => {
  await story(page, 'forms-multiselect--default')
  await page.getByRole('listbox', { name: 'Roles' }).selectOption(['reader', 'owner'])
  await page.getByRole('button', { name: 'Apply' }).click()
  await expect(page.locator('output')).toHaveText('reader, owner')
})

test('RTL dark user workflow passes axe and visual comparison', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 720 })
  await story(page, 'data-table--persian-dark')
  const main = page.getByRole('main')
  await expect(main.getByRole('table', { name: 'کاربران' })).toBeVisible()
  await expect(main).toHaveCSS('direction', 'rtl')
  await page.addScriptTag({ content: axe.source })
  const violations = await page.evaluate(async () =>
    (await window.axe.run('main')).violations.map(({ id }) => id))
  expect(violations).toEqual([])
  await expect(main).toHaveScreenshot('user-table-rtl-dark.png')
})
