import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'

test('opens the Angular dashboard after real OTP confirmation and changes resource ACL', async t => {
  const password = process.env.WCP_DEMO_PASSWORD
  assert.ok(password, 'Set WCP_DEMO_PASSWORD to the running development realm password')
  const browser = await chromium.launch({ channel: 'chrome' })
  const cleanup = []
  t.after(async () => {
    try { for (const clean of cleanup.reverse()) await clean() }
    finally { await browser.close() }
  })
  const page = await browser.newPage()
  const origin = 'http://127.0.0.1:5175'
  const demo = origin + '/examples/frontend/frameworks/dist/angular-demo/'
  const api = '/v1/demo/demo-a/'
  const desktop = { width: 1366, height: 900 }
  const mobile = { width: 375, height: 812 }
  async function checkLayout(name) {
    for (const [label, viewport] of [['desktop', desktop], ['mobile', mobile]]) {
      await page.setViewportSize(viewport)
      await page.evaluate(() => document.fonts.ready)
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth),
        name + ' must fit the ' + label + ' viewport')
      if (process.env.WCP_DEMO_SCREENSHOTS) {
        await page.screenshot({path: process.env.WCP_DEMO_SCREENSHOTS + '/' + name + '-' + label + '.png', fullPage: true})
      }
    }
    await page.setViewportSize(desktop)
  }
  await page.goto(demo)
  await page.getByRole('heading', { name: 'ورود مدیر دمو' }).waitFor()
  await checkLayout('login')
  const verifyUrl = url => /^\/v1\/demo\/demo-a\/otp\/[0-9a-f-]+$/.test(url.pathname)
  const request = page.waitForRequest(item => verifyUrl(new URL(item.url())))
  let proceed
  const pauseVerification = new Promise(resolve => { proceed = resolve })
  await page.route(verifyUrl, async route => {
    await pauseVerification
    await route.continue()
  })
  await page.getByRole('button', { name: 'ورود با Keycloak' }).click()
  const username = page.locator('#username')
  await username.waitFor()
  assert.equal(await username.inputValue(), 'wcp-demo')
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  await page.waitForURL(demo)
  const verification = await request
  const { code } = verification.postDataJSON()
  try {
    assert.match(code, /^[0-9]{6}$/)
    assert.equal(await page.getByLabel('کد یک‌بارمصرف').inputValue(), code)
    assert.equal(await page.getByRole('heading', { name: 'داشبورد کاربران' }).count(), 0)
  } finally { proceed() }
  await page.getByRole('heading', { name: 'داشبورد کاربران' }).waitFor()
  await checkLayout('dashboard')
  const rail = page.locator('wcp-sidebar')
  const table = page.locator('wcp-table')
  assert.ok((await rail.boundingBox()).x > (await table.boundingBox()).x)
  await rail.getByRole('link', { name: 'دسترسی منابع' }).click()
  assert.equal(new URL(page.url()).hash, '#access')
  const headers = { Authorization: (await verification.allHeaders()).authorization }
  const suffix = Date.now().toString(36)
  const roleResponse = await page.request.post(origin + api + 'roles', { headers, data: { name: 'نقش ' + suffix } })
  assert.equal(roleResponse.status(), 201)
  const role = await roleResponse.json()
  cleanup.push(async () => {
    const response = await page.request.get(origin + api + 'grants', { headers })
    if (response.ok()) {
      for (const grant of await response.json()) {
        if (grant.roleId === role.id) await page.request.delete(origin + api + 'grants/' + grant.id, { headers })
      }
    }
    await page.request.delete(origin + api + 'roles/' + role.id, { headers })
  })
  const userResponse = await page.request.post(origin + api + 'users', {
    headers, data: { name: 'کاربر ' + suffix, subject: 'angular-' + suffix, active: true, roleId: role.id },
  })
  assert.equal(userResponse.status(), 201)
  const user = await userResponse.json()
  cleanup.push(() => page.request.delete(origin + api + 'users/' + user.id, { headers }))
  await page.getByRole('button', { name: 'به‌روزرسانی' }).click()
  await page.getByRole('cell', { name: user.name }).waitFor()
  await page.getByLabel('نقش', { exact: true }).selectOption(role.id)
  await page.getByLabel('شناسهٔ منبع').fill('angular-' + suffix)
  await page.getByRole('button', { name: 'افزودن مجوز' }).click()
  const entry = page.getByRole('listitem').filter({ hasText: 'angular-' + suffix })
  await entry.waitFor()
  await entry.getByRole('button', { name: 'حذف مجوز' }).click()
  await entry.waitFor({ state: 'detached' })
})
