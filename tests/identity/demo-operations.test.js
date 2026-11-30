import assert from 'node:assert/strict'
import test from 'node:test'
import { chromium } from 'playwright'

test('runs management, ACL, OTP and email from the Persian demo portal', async t => {
  const password = process.env.WCP_DEMO_PASSWORD
  const browser = await chromium.launch({ channel: 'chrome' })
  t.after(() => browser.close())
  const page = await browser.newPage()
  const portal = 'http://127.0.0.1:5175/apps/admin-portal/tenant-access.html'
  await page.goto(portal)
  await page.getByRole('button', { name: 'ورود' }).click()
  await page.locator('#username').fill('wcp-demo')
  await page.locator('#password').fill(password)
  await page.locator('#kc-login').click()
  await page.getByRole('heading', { name: 'عملیات دمو' }).waitFor()
  assert.equal(await page.evaluate(async () => (await document.fonts.load('16px "WCP Yekan"', 'فارسی')).some(font => font.status === 'loaded')), true)
  assert.equal(await page.locator('html').getAttribute('dir'), 'rtl')

  const section = path => page.locator('#operation-' + path)
  const api = '/v1/demo/demo-a/'
  const run = async (area, label, endpoint, status) => {
    const result = page.waitForResponse(response => new URL(response.url()).pathname === api + endpoint &&
      (['inbox','roles','users','grants'].includes(endpoint) && label !== 'خواندن صندوق'
        ? response.request().method() === 'POST' : true))
    await section(area).getByRole('button', { name: label, exact: true }).click()
    const response = await result
    assert.equal(response.status(), status, await response.text())
    return response.json()
  }
  const suffix = Date.now().toString(36)
  await section('roles').getByLabel('نام نقش').fill('گزارش‌خوان ' + suffix)
  const role = await run('roles', 'ایجاد نقش', 'roles', 201)
  await section('users').getByLabel('شناسهٔ OIDC کاربر (sub)').fill('reader-' + suffix)
  await section('users').getByLabel('نام کاربر').fill('کاربر دمو')
  await section('users').getByLabel('نقش کاربر').selectOption(role.id)
  await run('users', 'ایجاد کاربر', 'users', 201)
  await section('grants').getByLabel('نقش موردنظر').selectOption(role.id)
  await run('grants', 'ثبت مجوز', 'grants', 201)
  await section('decisions').getByLabel('شناسهٔ OIDC کاربر').fill('reader-' + suffix)
  const allowed = await run('decisions', 'بررسی ACL', 'decisions', 200)
  assert.equal(allowed.allowed, true)
  await section('decisions').getByLabel('شناسهٔ منبع مورد بررسی').fill('payroll')
  const denied = await run('decisions', 'بررسی ACL', 'decisions', 200)
  assert.equal(denied.allowed, false)

  const otp = await run('otp', 'ارسال OTP', 'otp', 201)
  const inbox = await run('inbox', 'خواندن صندوق', 'inbox', 200)
  const code = inbox.find(message => message.id === otp.challengeId).body
  await section('verify').getByLabel('کد شش‌رقمی').fill(code)
  assert.deepEqual(await run('verify', 'تأیید کد', 'otp/' + otp.challengeId, 200), { verified: true })

  await section('emails').getByLabel('موضوع ایمیل').fill('تحویل آزمایشی ' + suffix)
  await section('emails').getByLabel('متن ایمیل').fill('متن فارسی پیام')
  const delivery = await run('emails', 'ارسال ایمیل', 'emails', 201)
  const finalInbox = await run('inbox', 'خواندن صندوق', 'inbox', 200)
  assert.equal(finalInbox.find(message => message.id === delivery.id).body, 'متن فارسی پیام')
  assert.equal(finalInbox.some(message => message.id === otp.challengeId), false)
})
