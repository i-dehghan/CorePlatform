import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'

test('logs in with Keycloak, enforces Tenant boundaries, and signs out', async t => {
  const password = process.env.WCP_DEMO_PASSWORD
  assert.ok(password, 'Set WCP_DEMO_PASSWORD to the running development realm password')
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const portal = 'http://127.0.0.1:5175/apps/admin-portal/tenant-access.html'
  const catalog = new URL('./api-catalog.html', portal)
  await page.goto(catalog.href)
  await page.getByRole('button', { name: 'اجرای درخواست وضعیت' }).click()
  const status = page.getByLabel('پاسخ درخواست وضعیت')
  await status.getByText(/HTTP 200/).waitFor()
  assert.match(await status.textContent(), /"status": "healthy"/)
  assert.match(await status.textContent(), /X-Correlation-ID:/)
  for (const title of ['قرارداد OpenAPI وضعیت', 'قرارداد OpenAPI عضویت']) {
    const path = await page.getByRole('link', { name: title }).getAttribute('href')
    const response = await page.request.get(new URL(path, catalog).href)
    assert.equal(response.ok(), true)
    assert.equal((await response.json()).openapi, '3.1.0')
  }
  await page.getByRole('searchbox', { name: 'جست‌وجوی عملیات' }).fill('verifyOtp')
  await page.getByRole('link', { name: /تأیید OTP/ }).click()
  assert.equal(new URL(page.url()).hash, '#verifyOtp')
  await page.getByRole('heading', { name: 'تأیید OTP' }).waitFor()
  await page.locator('#operation').getByRole('cell', { name: 'challengeId', exact: true }).waitFor()
  await page.locator('#operation').getByRole('cell', { name: '422', exact: true }).waitFor()
  await page.locator('#operation').getByRole('cell', { name: 'verified', exact: true }).waitFor()
  for (const width of [375, 1366]) {
    await page.setViewportSize({ width, height: 900 })
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth))
  }
  await page.getByRole('link', { name: 'پنل دمو', exact: true }).click()
  await page.getByRole('button', { name: 'ورود' }).click()
  await page.waitForURL(url => url.pathname.endsWith('/protocol/openid-connect/auth'))
  const parameters = new URL(page.url()).searchParams
  assert.equal(parameters.get('response_type'), 'code')
  assert.equal(parameters.get('code_challenge_method'), 'S256')
  assert.ok(parameters.get('code_challenge'))
  await page.locator('#username').fill('wcp-demo')
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  await page.getByText('وارد شده‌اید.', { exact: true }).waitFor()
  assert.equal(page.url(), portal)

  async function checkMembership(id, code) {
    await page.locator('#tenant-id').fill(id)
    const request = page.waitForResponse(response =>
      new URL(response.url()).pathname === '/v1/tenants/' + id + '/membership')
    await page.getByRole('button', { name: 'بررسی عضویت' }).click()
    const response = await request
    assert.equal(response.status(), code)
  }

  await checkMembership('demo-a', 200)
  await page.getByText('عضویت تأیید شد. نقش: عضو.', { exact: true }).waitFor()
  await checkMembership('demo-b', 403)
  await page.getByText('به این Tenant دسترسی ندارید.', { exact: true }).waitFor()
  await page.getByRole('button', { name: 'خروج' }).click()
  await page.getByText('برای بررسی عضویت وارد شوید.', { exact: true }).waitFor()
  assert.equal(new URL(page.url()).pathname, new URL(portal).pathname)
})
