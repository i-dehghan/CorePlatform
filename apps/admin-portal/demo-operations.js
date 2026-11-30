import contract from '../../packages/contracts/demo-operations.openapi.json'

const tenant = import.meta.env.VITE_WCP_DEMO_TENANT ?? 'demo-a'
const api = '/v1/demo/' + encodeURIComponent(tenant)

const forms = [
  ['roles', 'نقش‌ها', [
    ['name', 'نام نقش', 80],
  ]],
  ['users', 'کاربران Tenant', [
    ['subject', 'شناسهٔ OIDC کاربر (sub)', 128],
    ['name', 'نام کاربر', 80],
    ['roleId', 'نقش کاربر', 'role'],
    ['active', 'کاربر فعال است', 'checkbox'],
  ]],
  ['grants', 'ACL منابع', [
    ['roleId', 'نقش موردنظر', 'role'],
    ['resource', 'شناسهٔ منبع', 63, 'reports'],
  ]],
  ['decisions', 'بررسی مجوز کاربر', [
    ['subject', 'شناسهٔ OIDC کاربر', 128],
    ['resource', 'شناسهٔ منبع مورد بررسی', 63, 'reports'],
  ]],
  ['otp', 'صدور OTP', [
    ['to', 'گیرندهٔ OTP', 80, 'demo@example.test'],
  ]],
  ['verify', 'تأیید OTP', [
    ['challengeId', 'شناسهٔ درخواست OTP', 36],
    ['code', 'کد شش‌رقمی', 6],
  ]],
  ['emails', 'ارسال ایمیل آزمایشی', [
    ['to', 'گیرندهٔ ایمیل', 80, 'demo@example.test'],
    ['subject', 'موضوع ایمیل', 120],
    ['body', 'متن ایمیل', 2000],
  ]],
  ['inbox', 'صندوق تحویل محلی', []],
]
const collections = ['roles', 'users', 'grants']
const localize = value => value ? 'مجاز' : 'رد دسترسی'

function element(tag, text) {
  const node = document.createElement(tag)
  if (text) node.textContent = text
  return node
}

export function mountOperations(root, getUser) {
  const roleFields = []
  const show = root.querySelector('#operations-result')
  const panels = root.querySelector('.catalog')
  let busy = false

  async function call(path, method, data, display = true) {
    const user = await getUser()
    if (!user || user.expired) throw new Error('نشست منقضی شده است. دوباره وارد شوید.')
    const headers = { Authorization: 'Bearer ' + user.access_token }
    if (data) headers['content-type'] = 'application/json'
    const response = await fetch(api + '/' + path, {
      method, headers, body: data && JSON.stringify(data), signal: AbortSignal.timeout(7000),
    })
    const body = await response.json()
    if (display || !response.ok) {
      show.textContent = 'HTTP ' + response.status + '\n' + JSON.stringify(body, null, 2)
    }
    if (!response.ok) throw new Error(body.title ?? 'درخواست ناموفق بود.')
    return body
  }

  async function execute(operation) {
    if (busy) return
    busy = true
    const enabledButtons = [...panels.querySelectorAll('button:not([disabled])')]
    for (const control of enabledButtons) control.disabled = true
    root.querySelector('#operations-error').textContent = ''
    try {
      await operation()
    } catch (error) {
      root.querySelector('#operations-error').textContent = error.message
    } finally {
      for (const control of enabledButtons) control.disabled = false
      busy = false
    }
  }

  for (const [kind, title, fields] of forms) {
    const panel = element('section')
    panel.id = 'operation-' + kind
    const heading = element('h3', title)
    const form = element('form')
    const table = element('ul')
    let editing = ''
    panel.append(heading, form, table)
    panels.append(panel)

    for (const [name, label, spec, initial] of fields) {
      const field = element(spec === 'role' ? 'select' : name === 'body' ? 'textarea' : 'input')
      field.name = name
      const wrapper = element('label', label)
      wrapper.append(field)
      form.append(wrapper)
      field.required = spec !== 'checkbox'
      if (spec === 'checkbox') {
        field.type = 'checkbox'
        field.defaultChecked = true
      } else if (spec === 'role') {
        roleFields.push(field)
      } else {
        field.maxLength = spec
        field.defaultValue = initial ?? ''
        if (['to', 'code', 'challengeId', 'resource'].includes(name)) field.dir = 'ltr'
        if (name === 'to') field.type = 'email'
        if (name === 'code') field.inputMode = 'numeric'
      }
    }

    function render(items) {
      table.replaceChildren()
      if (kind === 'roles') {
        for (const field of roleFields) {
          const previous = field.value
          field.replaceChildren(...items.map(({ id, name }) => new Option(name, id)))
          if (items.some(item => item.id === previous)) field.value = previous
        }
      }
      for (const item of items) {
        const entry = element('li', item.kind
          ? item.to + ' — ' + item.subject + ' — ' + item.body
          : item.name ?? item.resource)
        if (item.kind) entry.dir = 'auto'
        if (kind === 'users') entry.append(' — ' + item.subject + (item.active ? ' — فعال' : ' — غیرفعال'))
        if (kind === 'grants') entry.append(' — ' + item.roleId)
        if (collections.includes(kind)) {
          if (kind !== 'grants') {
            const edit = element('button', 'ویرایش')
            edit.type = 'button'
            edit.onclick = () => {
              editing = item.id
              for (const [key, , spec] of fields) {
                if (spec === 'checkbox') form.elements[key].checked = item[key]
                else form.elements[key].value = item[key]
              }
              submit.textContent = 'ذخیرهٔ ویرایش'
              cancel.hidden = false
            }
            entry.append(' ', edit)
          }
          const remove = element('button', 'حذف')
          remove.type = 'button'
          remove.onclick = () => {
            if (!window.confirm('این رکورد حذف شود؟')) return
            void execute(async () => {
              await call(kind + '/' + item.id, 'DELETE')
              if (editing === item.id) cancel.click()
              render(await call(kind, 'GET', undefined, false))
            })
          }
          entry.append(' ', remove)
        }
        table.append(entry)
      }
    }

    const labels = { roles: 'ایجاد نقش', users: 'ایجاد کاربر', grants: 'ثبت مجوز', decisions: 'بررسی ACL',
      otp: 'ارسال OTP', verify: 'تأیید کد', emails: 'ارسال ایمیل', inbox: 'خواندن صندوق' }
    const submit = element('button', labels[kind])
    form.append(submit)
    const cancel = element('button', 'لغو ویرایش')
    cancel.type = 'button'
    cancel.hidden = true
    cancel.onclick = () => {
      editing = ''
      form.reset()
      submit.textContent = labels[kind]
      cancel.hidden = true
    }
    if (collections.includes(kind)) {
      const list = element('button', 'بارگیری فهرست')
      list.type = 'button'
      list.onclick = () => void execute(async () => render(await call(kind, 'GET')))
      form.append(' ', cancel, ' ', list)
    }
    form.onsubmit = event => {
      event.preventDefault()
      void execute(async () => {
        if (kind === 'inbox') return render(await call(kind, 'GET'))
        const data = Object.fromEntries(new FormData(form))
        if (kind === 'users') data.active = form.elements.active.checked
        let path = kind
        if (kind === 'verify') {
          path = 'otp/' + encodeURIComponent(data.challengeId)
          delete data.challengeId
        } else if (editing) {
          path += '/' + editing
        }
        const result = await call(path, editing ? 'PUT' : 'POST', data)
        if (kind === 'decisions') table.replaceChildren(element('li', localize(result.allowed)))
        if (kind === 'otp') root.querySelector('#operation-verify [name=challengeId]').value = result.challengeId
        if (collections.includes(kind)) {
          cancel.click()
          render(await call(kind, 'GET', undefined, false))
        }
      })
    }
  }
}

export function renderOperationsCatalog(root) {
  for (const [path, methods] of Object.entries(contract.paths)) {
    const entry = element('li')
    const command = element('code', Object.keys(methods).map(method => method.toUpperCase()).join(' / ') + ' ' + path)
    entry.append(command)
    root.append(entry)
  }
}
