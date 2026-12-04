import { UserManager } from 'oidc-client-ts'
import { mountOperations } from './demo-operations.js'
import { ApiError, createWcpClient } from '../../packages/sdk/index.js'

const pageUrl = new URL(location.pathname, location.origin).href
const manager = new UserManager({
  authority: import.meta.env.VITE_OIDC_ISSUER ?? 'http://127.0.0.1:8182/realms/wcp-local',
  client_id: 'wcp-admin-portal',
  redirect_uri: pageUrl,
  post_logout_redirect_uri: pageUrl,
  scope: 'openid',
  response_type: 'code',
  automaticSilentRenew: false,
})

const signIn = document.querySelector('#sign-in')
const signOut = document.querySelector('#sign-out')
const form = document.querySelector('#membership-form')
const tenantId = document.querySelector('#tenant-id')
const result = document.querySelector('#membership-result')

function renderSession(user) {
  const active = Boolean(user && !user.expired)
  signIn.hidden = active
  signOut.hidden = !active
  form.hidden = !active
  operations.hidden = !active
  result.textContent = active ? 'وارد شده‌اید.' : 'برای بررسی عضویت وارد شوید.'
}

signIn.addEventListener('click', async () => {
  try {
    await manager.signinRedirect()
  } catch {
    result.textContent = 'شروع ورود امکان‌پذیر نبود.'
  }
})

signOut.addEventListener('click', async () => {
  try {
    await manager.signoutRedirect()
  } catch {
    await manager.removeUser()
    renderSession(null)
    result.textContent = 'نشست محلی بسته شد. خروج از ارائه‌دهنده تأیید نشد.'
  }
})

form.addEventListener('submit', async event => {
  event.preventDefault()
  const user = await manager.getUser()
  if (!user || user.expired) {
    renderSession(null)
    return
  }

  const button = form.querySelector('button')
  button.disabled = true
  try {
    const client = createWcpClient({
      baseUrl: location.origin,
      getAccessToken: () => user.access_token,
    })
    const { role } = await client.tenants.getMyTenantMembership(tenantId.value)
    result.textContent = role === 'admin' ? 'عضویت تأیید شد. نقش: مدیر.' : 'عضویت تأیید شد. نقش: عضو.'
  } catch (error) {
    if (error instanceof ApiError && error.status === 403) {
      result.textContent = 'به این Tenant دسترسی ندارید.'
    } else if (error instanceof ApiError && error.status === 401) {
      await manager.removeUser()
      renderSession(null)
    } else {
      result.textContent = 'بررسی عضویت امکان‌پذیر نبود.'
    }
  } finally {
    button.disabled = false
  }
})

const operations = document.querySelector('#demo-operations')
mountOperations(operations, () => manager.getUser())

const params = new URLSearchParams(location.search)
if (params.has('state') && (params.has('code') || params.has('error'))) {
  try {
    const user = await manager.signinRedirectCallback()
    renderSession(user)
    if (user.state === 'angular-demo') {
      location.replace('/examples/frontend/frameworks/dist/angular-demo/#verify')
    }
  } catch {
    renderSession(null)
    result.textContent = 'ورود تکمیل نشد.'
  } finally {
    history.replaceState(null, '', pageUrl)
  }
} else if (params.has('state')) {
  try {
    await manager.signoutRedirectCallback()
  } finally {
    history.replaceState(null, '', pageUrl)
    renderSession(null)
  }
} else {
  renderSession(await manager.getUser())
}
