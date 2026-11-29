import { expect, test } from '@playwright/test'

test('portal displays the status from the running service', async ({ page }) => {
  const statusResponse = page.waitForResponse(response => new URL(response.url()).pathname === '/v1/status')
  await page.goto('http://127.0.0.1:5173/apps/admin-portal/')
  const response = await statusResponse
  expect(response.status()).toBe(200)
  expect(await response.json()).toEqual({ status: 'healthy' })
  await expect(page.getByRole('status')).toHaveText('فعال')
})
