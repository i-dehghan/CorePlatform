import statusContract from '../../packages/contracts/service-status.openapi.json'
import membershipContract from '../../packages/contracts/tenant-access.openapi.json'
import demoContract from '../../packages/contracts/demo-operations.openapi.json'

const issuer = (import.meta.env.VITE_OIDC_ISSUER ?? 'http://127.0.0.1:8182/realms/wcp-local').replace(/\/$/, '')
const tenant = import.meta.env.VITE_WCP_DEMO_TENANT ?? 'demo-a'
const groups = {
  status: 'عملیات و هویت', membership: 'عضویت Tenant', users: 'کاربران و نقش‌ها',
  roles: 'کاربران و نقش‌ها', grants: 'دسترسی منابع', decisions: 'دسترسی منابع',
  resources: 'دسترسی منابع', otp: 'OTP و تحویل پیام', inbox: 'OTP و تحویل پیام', emails: 'OTP و تحویل پیام',
}
const labels = {
  getServiceStatus: 'بررسی سلامت سرویس', getMyTenantMembership: 'عضویت کاربر جاری',
  listRoles: 'فهرست نقش‌ها', createRoles: 'ساخت نقش', updateRoles: 'ویرایش نقش', deleteRoles: 'حذف نقش',
  listUsers: 'فهرست کاربران', createUsers: 'ساخت پروفایل کاربر', updateUsers: 'ویرایش پروفایل', deleteUsers: 'حذف پروفایل',
  listGrants: 'فهرست مجوزها', createGrants: 'افزودن مجوز', deleteGrants: 'حذف مجوز',
  readResource: 'خواندن منبع', previewResourceAccess: 'پیش‌نمایش تصمیم ACL',
  issueOtp: 'صدور OTP', verifyOtp: 'تأیید OTP', sendDemoEmail: 'ارسال ایمیل دمو', listDemoInbox: 'خواندن صندوق محلی',
}
const guidance = {
  getServiceStatus: 'برای بررسی دسترس‌پذیری سرویس، این درخواست عمومی را اجرا کنید. شناسهٔ درخواست در سربرگ پاسخ برمی‌گردد.',
  getMyTenantMembership: 'توکن کاربر جاری را ارسال کنید. برای demo-a نقش عضویت و برای demo-b پاسخ رد دسترسی را مشاهده کنید.',
  createUsers: 'ابتدا نقش بسازید و شناسهٔ آن را در roleId قرار دهید. subject شناسهٔ حساب موجود در OIDC است.',
  updateUsers: 'شناسهٔ پروفایل را از فهرست کاربران بردارید. برای غیرفعال‌کردن پروفایل، active را false بفرستید.',
  createGrants: 'شناسهٔ نقش و نام منبع را ارسال کنید. مجوز ثبت‌شده اجازهٔ خواندن آن منبع را به کاربران فعال آن نقش می‌دهد.',
  readResource: 'درخواست را با توکن کاربر واقعی بفرستید. API مجوز خواندن همان منبع را روی سرور بررسی می‌کند.',
  previewResourceAccess: 'توکن مدیر لازم است. پاسخ ۲۰۰ می‌تواند allowed برابر false داشته باشد. دسترسی واقعی از مسیر خواندن منبع بررسی می‌شود.',
  issueOtp: 'گیرنده باید example.test باشد. challengeId را نگه دارید، کد را از صندوق بخوانید، سپس درخواست تأیید را بفرستید.',
  verifyOtp: 'challengeId صدور و کد شش‌رقمی صندوق را بفرستید. کد ۵ دقیقه اعتبار دارد، یک بار مصرف می‌شود و پس از ۵ خطا از دسترس خارج می‌شود.',
  sendDemoEmail: 'از گیرندهٔ example.test استفاده کنید. شناسهٔ تحویل را در پاسخ بگیرید و پیام را در صندوق محلی پیدا کنید.',
  listDemoInbox: 'توکن مدیر لازم است. code مربوط به OTP در فیلد body پیام با kind برابر otp قرار دارد. فقط برای ارائهٔ محلی استفاده کنید.',
}
const statusText = {
  200: 'عملیات موفق', 201: 'ایجاد یا تحویل موفق', 400: 'ورودی نامعتبر', 401: 'توکن مفقود یا نامعتبر',
  403: 'مجوز کافی نیست', 404: 'رکورد یا Tenant پیدا نشد', 409: 'تعارض با وضعیت فعلی', 422: 'کد اشتباه',
  429: 'محدودیت درخواست', 503: 'سرویس وابسته در دسترس نیست',
}
const nextStep = {
  400: 'فیلدهای الزامی و قالب داده را بررسی کنید.',
  401: 'توکن معتبر جدید بگیرید و Authorization را بررسی کنید.',
  403: 'نقش، عضویت یا ACL منبع را بررسی کنید.',
  404: 'شناسه را از عملیات فهرست بردارید و Tenant را بررسی کنید.',
  409: 'وضعیت فعلی رکورد یا اعتبار challenge را بررسی کنید.',
  422: 'کد همان challenge را دوباره بررسی کنید.',
  429: 'محدودیت را بررسی کنید. برای صدور مجدد OTP حداقل ۳۰ ثانیه صبر کنید.',
  503: 'دسترس‌پذیری سرویس وابسته را بررسی کنید و سپس دوباره تلاش کنید.',
}
const uuid = '3fa85f64-5717-4562-b3fc-2c963f66afa6'
const exampleValues = {
  tenant, tenantId: tenant, subject: 'demo-reader', to: 'demo@example.test', name: 'Report reader',
  resource: 'reports', role: 'member', code: '123456', body: 'Hello from WebNegah', status: 'healthy',
}
const operationEntries = [statusContract, membershipContract, demoContract].flatMap(contract =>
  Object.entries(contract.paths).flatMap(([path, methods]) =>
    Object.entries(methods).map(([method, details]) => ({
      contract, path, details, method, id: details.operationId,
      group: groups[Object.keys(groups).find(key => path.split('/').includes(key))] ?? groups.status,
    })),
  ),
)
operationEntries.splice(1, 0, { id: 'oidc', group: groups.status })

const nav = document.querySelector('#operations-nav')
const search = document.querySelector('#api-search')
const article = document.querySelector('#operation')

function node(tag, value, className) {
  const element = document.createElement(tag)
  element.textContent = value ?? ''
  if (className) element.className = className
  return element
}

function resolve(contract, item) {
  if (!item?.$ref?.startsWith('#/')) return item
  return item.$ref.slice(2).split('/').reduce((value, key) => value[key], contract)
}

function codeBlock(value) {
  const pre = node('pre')
  pre.dir = 'ltr'
  pre.append(node('code', value))
  return pre
}

function makeTable(headers, rows, leftColumns = []) {
  const region = node('div', '', 'table-wrap')
  const table = node('table')
  const head = table.createTHead().insertRow()
  for (const header of headers) {
    const cell = node('th', header)
    cell.scope = 'col'
    head.append(cell)
  }
  const body = table.createTBody()
  for (const row of rows) {
    const tr = body.insertRow()
    row.forEach((value, index) => {
      const td = tr.insertCell()
      if (leftColumns.includes(index)) {
        const code = node('code', value)
        code.dir = 'ltr'
        td.append(code)
      } else td.textContent = value
    })
  }
  region.append(table)
  return region
}

function schemaType(schema = {}) {
  const limits = [
    schema.format, schema.enum?.join(' | '), schema.pattern, schema.const === undefined ? '' : String(schema.const),
    schema.minLength === undefined ? '' : 'min=' + schema.minLength,
    schema.maxLength === undefined ? '' : 'max=' + schema.maxLength,
  ].filter(Boolean)
  const type = schema.type === 'array' ? 'array of ' + schemaType(schema.items) : schema.type ?? 'value'
  return [type, ...limits].join(' · ')
}

function example(contract, schema, field = '', context = 'response') {
  schema = resolve(contract, schema)
  if (!schema) return undefined
  if (schema.const !== undefined) return schema.const
  if (schema.enum) return schema.enum[0]
  if (schema.type === 'object') {
    return Object.fromEntries(Object.entries(schema.properties ?? {})
      .map(([key, value]) => [key, example(contract, value, key, context)]))
  }
  if (schema.type === 'array') return [example(contract, schema.items, '', context)]
  if (schema.type === 'boolean') return true
  if (schema.type === 'integer') return 1796112000000
  if (schema.format === 'uuid') return uuid
  if (schema.format === 'date-time') return '2026-12-01T10:05:00Z'
  if (field === 'subject' && context === 'sendDemoEmail') return 'WebNegah demo'
  return exampleValues[field] ?? 'example'
}

function json(value) { return JSON.stringify(value, null, 2) }

function marker(method) { return node('bdi', method.toUpperCase(), 'verb ' + method) }

function appendTitle(title, description) {
  const heading = node('h2', title)
  heading.id = 'operation-title'
  heading.tabIndex = -1
  article.replaceChildren(heading, node('p', description))
  document.title = title + ' | کاتالوگ API وب‌نگاه'
}

function renderOidc() {
  appendTitle( 'ورود و خروج با OIDC', 'برای ورود، از Authorization Code همراه PKCE استفاده کنید. آدرس‌های واقعی را از سند Discovery بگیرید.')
  const link = node('a', 'باز کردن سند OIDC Discovery')
  link.href = issuer + '/.well-known/openid-configuration'
  const portal = node('a', ' اجرای ورود در پنل')
  portal.href = './tenant-access.html'
  article.append(link, portal)
  const steps = [
    ['درخواست ورود', 'GET authorization_endpoint', 'client_id، redirect_uri، response_type=code، scope=openid، state، code_challenge، code_challenge_method=S256',
      'بازگشت به redirect_uri همراه code و state', 'access_denied، invalid_request'],
    ['دریافت توکن', 'POST token_endpoint', 'grant_type=authorization_code، client_id، code، redirect_uri، code_verifier در بدنهٔ فرم',
      'access_token، token_type، expires_in؛ id_token در گردش‌کار OIDC', 'invalid_grant، invalid_client'],
    ['خروج', 'GET end_session_endpoint', 'id_token_hint، post_logout_redirect_uri ثبت‌شده، state اختیاری',
      'بازگشت مرورگر به مسیر ثبت‌شده', 'invalid_request'],
  ]
  article.append(node('h3', 'مراحل و قرارداد مصرف'), makeTable(
    ['مرحله', 'مسیر کشف‌شده', 'ورودی', 'خروجی', 'خطاهای نمونه'], steps, [1, 4],
  ))
}

function attachStatus(path) {
  article.append(document.querySelector('#live-status').content.cloneNode(true))
  const button = article.querySelector('#run-status')
  const output = article.querySelector('#status-response')
  button.addEventListener('click', async () => {
    button.disabled = true
    output.textContent = '…'
    try {
      const response = await fetch(path, { signal: AbortSignal.timeout(5000) })
      const correlationId = response.headers.get('x-correlation-id')
      const body = await response.json()
      output.textContent = [
        'HTTP ' + response.status,
        ...(correlationId ? ['X-Correlation-ID: ' + correlationId] : []),
        '',
        json(body),
      ].join('\n')
    } catch {
      output.textContent = 'دریافت پاسخ JSON از سرویس وضعیت ممکن نشد.'
    } finally { button.disabled = false }
  })
}

function renderEndpoint(entry) {
  const { contract, path, details, method, id } = entry
  const secured = Boolean((details.security ?? contract.security)?.length)
  appendTitle(labels[id] ?? id, guidance[id] ?? (
    method === 'get' ? 'درخواست را برای خواندن داده‌های Tenant ارسال کنید.' : 'شناسه و فیلدهای لازم را مطابق جدول ارسال کنید.'
  ))
  const route = node('div', '', 'route')
  route.dir = 'ltr'
  route.append(marker(method), node('code', path))
  article.append(route, node('p', secured
    ? 'احراز هویت با Bearer JWT. برای عملیات مدیریت دمو، توکن مدیر Tenant را استفاده کنید.'
    : 'درخواست عمومی است.'))

  const paramEntries = (details.parameters ?? []).map(item => resolve(contract, item))
  const input = resolve(contract, details.requestBody)?.content?.['application/json']?.schema
  const inputRows = [
    ...paramEntries.map(item => [item.name, item.in, schemaType(item.schema), item.required ? 'الزامی' : 'اختیاری']),
    ...(secured ? [['Authorization', 'header', 'Bearer JWT', 'الزامی']] : []),
    ...Object.entries(input?.properties ?? {}).map(([name, schema]) =>
      [name, 'body', schemaType(resolve(contract, schema)), input.required?.includes(name) ? 'الزامی' : 'اختیاری']),
  ]
  article.append(node('h3', 'ورودی‌ها'), inputRows.length
    ? makeTable(['فیلد', 'محل', 'نوع و محدودیت', 'نیاز'], inputRows, [0, 1, 2])
    : node('p', 'پارامتر مسیر، بدنه و توکن لازم نیست.'))

  const samplePath = path.replace(/\{([^}]+)\}/g, (_, field) => exampleValues[field] ?? uuid)
  const command = ['curl -i', method !== 'get' ? '-X ' + method.toUpperCase() : '',
    secured ? '-H "Authorization: Bearer $ACCESS_TOKEN"' : '', input ? "-H 'Content-Type: application/json'" : '',
    input ? "-d '" + JSON.stringify(example(contract, input, '', id)) + "'" : '',
    "'" + new URL(samplePath, location.origin).href + "'",
  ].filter(Boolean).join(' \\\n  ')
  const requestHeading = node('div', '', 'request-heading')
  const copy = node('button', 'کپی cURL', 'copy')
  copy.type = 'button'
  copy.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(command)
      copy.textContent = 'کپی شد'
    } catch {
      copy.textContent = 'کپی دستی از نمونه'
    }
  })
  requestHeading.append(node('h3', 'نمونهٔ درخواست'), copy)
  article.append(requestHeading, codeBlock(command))
  if (id === 'getServiceStatus') attachStatus(path)

  const success = node('div', '', 'response-grid')
  const errors = []
  for (const [status, responseSpec] of Object.entries(details.responses)) {
    const response = resolve(contract, responseSpec)
    const schema = resolve(contract, response.content?.['application/json']?.schema)
    if (Number(status) >= 400) {
      errors.push([status, statusText[status] ?? 'خطا', response.description, nextStep[status] ?? ''])
      continue
    }
    const card = node('div', '', 'response')
    card.append(node('h4', 'HTTP ' + status + ' · ' + (statusText[status] ?? response.description)))
    if (schema) {
      const fields = resolve(contract, schema.items) ?? schema
      const rows = Object.entries(fields.properties ?? {}).map(([name, field]) =>
        [name, schemaType(resolve(contract, field)), fields.required?.includes(name) ? 'بله' : 'خیر'])
      if (schema.type === 'array') card.append(node('p', 'خروجی آرایه‌ای از رکوردهاست.'))
      if (rows.length) card.append(makeTable(['فیلد', 'نوع', 'الزامی'], rows, [0, 1]))
      card.append(codeBlock(json(example(contract, schema, '', id))))
    }
    const headers = Object.keys(response.headers ?? {})
    if (headers.length) card.append(node('p', 'سربرگ پاسخ · ' + headers.join('، ')))
    success.append(card)
  }
  article.append(node('h3', 'خروجی موفق'), success)
  if (errors.length) {
    article.append(node('h3', 'خطاهای مستند'), makeTable(['HTTP', 'معنی', 'شرح قرارداد', 'اقدام پیشنهادی'], errors, [0]))
    const sampleStatus = Number(errors[0][0])
    article.append(node('p', 'نمونهٔ بدنهٔ خطا با قالب application/problem+json'),
      codeBlock(json({ type: 'about:blank', status: sampleStatus, title: errors[0][2] })))
  }
}

function activeEntry() {
  return operationEntries.find(entry => '#' + entry.id === location.hash) ?? operationEntries[0]
}

function renderNav(active) {
  const query = search.value.toLowerCase().trim()
  const sections = new Map()
  nav.replaceChildren()
  for (const entry of operationEntries) {
    const title = labels[entry.id] ?? 'ورود و خروج با OIDC'
    if (query && ![title, entry.path, entry.method, entry.id, entry.group].some(
      item => item?.toLowerCase().includes(query),
    )) continue
    if (!sections.has(entry.group)) {
      const group = node('div')
      group.append(node('h2', entry.group))
      sections.set(entry.group, group)
      nav.append(group)
    }
    const link = node('a', '', 'endpoint-link')
    link.href = '#' + entry.id
    if (entry.id === active.id) link.setAttribute('aria-current', 'page')
    link.append(entry.method ? marker(entry.method) : node('bdi', 'OIDC', 'verb post'), node('span', title))
    sections.get(entry.group).append(link)
  }
  if (!sections.size) nav.append(node('p', 'عملیاتی پیدا نشد.'))
  const current = nav.querySelector('[aria-current]')
  const rail = nav.parentElement
  if (!query && current && rail.scrollHeight > rail.clientHeight) {
    const linkRect = current.getBoundingClientRect()
    const railRect = rail.getBoundingClientRect()
    if (linkRect.bottom > railRect.bottom || linkRect.top < railRect.top) {
      rail.scrollTop += linkRect.top - railRect.top - rail.clientHeight / 2
    }
  }
}

function render() {
  const entry = activeEntry()
  renderNav(entry)
  if (entry.id === 'oidc') renderOidc()
  else renderEndpoint(entry)
}

search.addEventListener('input', () => renderNav(activeEntry()))
window.addEventListener('hashchange', () => {
  render()
  article.querySelector('h2').focus({ preventScroll: true })
  article.scrollIntoView({ block: 'start' })
})
render()
