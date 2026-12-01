import { Component, CUSTOM_ELEMENTS_SCHEMA, computed, signal } from '@angular/core'
import { bootstrapApplication } from '@angular/platform-browser'
import { UserManager } from 'oidc-client-ts'
import '@webnegah/web-components/input-otp'
import '@webnegah/web-components/table'
import '@webnegah/web-components/sidebar'
import '@webnegah/web-components/menu'
import '@webnegah/web-components/button'

type User = { id: string; name: string; roleId: string; active: boolean }
type Role = { id: string; name: string }
type Grant = { id: string; roleId: string; resource: string }
type Message = { id: string; kind: string; body: string }

const callback = new URL('/apps/admin-portal/tenant-access.html', location.origin).href
const manager = new UserManager({
  authority: 'http://127.0.0.1:8182/realms/wcp-local',
  client_id: 'wcp-admin-portal',
  redirect_uri: callback,
  post_logout_redirect_uri: callback,
  scope: 'openid',
  response_type: 'code',
  automaticSilentRenew: false,
})

@Component({
  selector: 'wcp-angular-demo',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  templateUrl: './app.html',
})
class Demo {
  readonly stage = signal<'loading' | 'login' | 'otp' | 'dashboard'>('loading')
  readonly busy = signal(false)
  readonly error = signal('')
  readonly progress = signal('')
  readonly code = signal('')
  readonly roles = signal<Role[]>([])
  readonly users = signal<User[]>([])
  readonly grants = signal<Grant[]>([])
  readonly columns = [{ key: 'name', label: 'نام کاربر' }, { key: 'role', label: 'نقش' }, { key: 'state', label: 'وضعیت' }]
  readonly rows = computed(() => this.users().map(user => ({
    name: user.name, role: this.roleName(user.roleId), state: user.active ? 'فعال' : 'غیرفعال',
  })))

  constructor() {
    manager.events.addAccessTokenExpired(() => {
      this.stage.set('login')
      this.code.set('')
    })
    const autoVerify = location.hash === '#verify'
    if (autoVerify) history.replaceState(null, '', location.pathname + location.search)
    void this.run(async () => {
      const user = await manager.getUser()
      this.stage.set(user && !user.expired ? 'otp' : 'login')
    }).then(() => {
      if (autoVerify && this.stage() === 'otp') this.authenticate()
    })
  }

  roleName(id: string): string {
    return this.roles().find(role => role.id === id)?.name ?? id
  }

  login(): void {
    void this.run(() => manager.signinRedirect({ state: 'angular-demo', login_hint: 'wcp-demo' }))
  }

  logout(): void {
    this.stage.set('login')
    this.code.set('')
    void this.run(async () => {
      try { await manager.signoutRedirect() }
      catch (error) {
        await manager.removeUser()
        throw error
      }
    })
  }

  authenticate(): void {
    void this.run(async () => {
      this.code.set('')
      this.progress.set('در حال صدور کد از بک‌اند…')
      const { challengeId } = await this.request<{ challengeId: string }>('otp', 'POST', { to: 'angular-demo@example.test' })
      const messages = await this.request<Message[]>('inbox')
      const message = messages.find(item => item.kind === 'otp' && item.id === challengeId)
      if (!message || !/^[0-9]{6}$/.test(message.body)) throw new Error('کد در صندوق دمو پیدا نشد.')
      this.code.set(message.body)
      this.progress.set('کد در ورودی قرار گرفت. در حال تأیید…')
      const result = await this.request<{ verified: boolean }>('otp/' + encodeURIComponent(challengeId), 'POST', { code: this.code() })
      if (!result.verified) throw new Error('OTP تأیید نشد.')
      await this.refresh()
      this.stage.set('dashboard')
      this.code.set('')
    })
  }

  addGrant(event: Event, roleId: string, resource: string): void {
    event.preventDefault()
    void this.run(async () => {
      await this.request('grants', 'POST', { roleId, resource })
      this.grants.set(await this.request<Grant[]>('grants'))
    })
  }

  removeGrant(id: string): void {
    void this.run(async () => {
      await this.request('grants/' + encodeURIComponent(id), 'DELETE')
      this.grants.set(await this.request<Grant[]>('grants'))
    })
  }

  reload(): void { void this.run(() => this.refresh()) }

  private async refresh(): Promise<void> {
    const [users, roles, grants] = await Promise.all([
      this.request<User[]>('users'), this.request<Role[]>('roles'), this.request<Grant[]>('grants'),
    ])
    this.users.set(users)
    this.roles.set(roles)
    this.grants.set(grants)
  }

  private async request<T>(path: string, method = 'GET', body?: object): Promise<T> {
    const user = await manager.getUser()
    if (!user || user.expired) {
      this.stage.set('login')
      throw new Error('نشست منقضی شده است.')
    }
    const response = await fetch('/v1/demo/demo-a/' + path, {
      method,
      signal: AbortSignal.timeout(7000),
      headers: { Authorization: 'Bearer ' + user.access_token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body && JSON.stringify(body),
    })
    if (!response.ok) {
      if (response.status === 401) {
        await manager.removeUser()
        this.stage.set('login')
      }
      if (response.status === 403) throw new Error('این عملیات فقط برای مدیر Tenant مجاز است.')
      if (response.status === 429) throw new Error('برای درخواست مجدد کد، ۳۰ ثانیه صبر کنید.')
      if (response.status === 409) throw new Error('مجوز تکراری است یا کد دیگر اعتبار ندارد.')
      throw new Error('درخواست ناموفق بود. HTTP ' + response.status)
    }
    return response.json()
  }

  private async run(task: () => Promise<void>): Promise<void> {
    if (this.busy()) return
    this.busy.set(true)
    this.error.set('')
    try { await task() }
    catch (error) { this.error.set(error instanceof Error ? error.message : 'عملیات ناموفق بود.') }
    finally {
      this.busy.set(false)
      this.progress.set('')
    }
  }
}

bootstrapApplication(Demo).catch(console.error)
