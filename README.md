# WebNegah Core Platform

برای اجرای اولین Web Component در Storybook از Node.js 24 و npm استفاده کنید. آزمون مرورگر به Google Chrome نصب‌شده نیاز دارد.

```sh
npm ci
npm run storybook
npm test
npm run build-storybook
npm run test:browser
```

Storybook توسعه روی http://localhost:6006 اجرا می‌شود. خروجی قابل انتشار در `storybook-static/` قرار می‌گیرد. آزمون مرورگر همین خروجی را روی loopback اجرا می‌کند. تصاویر مرجع مقایسهٔ تصویری در `tests/browser/service-status.spec.js-snapshots/` برای Chrome روی Linux ثبت شده‌اند.

## استفاده از مؤلفه

ماژول `packages/web-components/service-status.js` را در مرورگر import کنید. فایل `packages/design-tokens/status.css` توکن‌های CSS روشن و تاریک را فراهم می‌کند.

```html
<wcp-service-status lang="fa" dir="rtl" state="healthy">
  سرویس Core
</wcp-service-status>
```

مقادیر `state` شامل `loading`، `healthy` و `unavailable` هستند. برچسب سرویس در slot پیش‌فرض قرار می‌گیرد. مستندات CSS Parts و کنترل‌های مؤلفه در Storybook در مسیر Operations / Service Status در دسترس‌اند.

[وضعیت پروژه](PROJECT_STATUS.md) · [معماری](ARCHITECTURE.md) · [قرارداد API](packages/contracts/service-status.openapi.json)

## اجرای مسیر وضعیت

پس از `npm ci`، در دو ترمینال جداگانه اجرا کنید:

```sh
npm run status
npm run portal
```

صفحهٔ وضعیت در http://127.0.0.1:5173/apps/admin-portal/ در دسترس است. نمونهٔ درخواست مستقیم به سرویس مستقل:

```sh
curl -i http://127.0.0.1:8080/v1/status
```

می‌توانید سرویس را جداگانه با `node services/status/server.js` اجرا کنید. پیش‌فرض‌ها `STATUS_HOST=127.0.0.1` و `STATUS_PORT=8080` هستند. اگر نشانی سرویس تغییر کرد، `STATUS_ORIGIN` را هنگام اجرای `npm run portal` تنظیم کنید. سرویس فعلی وضعیت همین فرایند را گزارش می‌کند. آزمون مرورگر سرویس و portal را خودش روی loopback راه‌اندازی می‌کند.

## اجرای ورود و عضویت Tenant

پیش‌نیاز این مسیر Docker Compose، Node.js 24 و Google Chrome برای آزمون است.
در یک ترمینال رمز موقت ایجاد و Keycloak محلی را راه‌اندازی کنید:

```sh
export WCP_DEMO_PASSWORD="$(openssl rand -hex 24)"
docker compose -p wcp-identity -f infrastructure/local/keycloak/compose.yaml up -d
```

در دو ترمینال دیگر، از ریشهٔ مخزن اجرا کنید:

```sh
OIDC_ISSUER=http://127.0.0.1:8182/realms/wcp-local \
  TENANT_MEMBERSHIPS_FILE=infrastructure/local/keycloak/memberships.demo.json \
  npm run tenant-access
```

```sh
npm run portal -- --port 5175 --bypass-lock
```

صفحهٔ [عضویت Tenant](http://127.0.0.1:5175/apps/admin-portal/tenant-access.html)
با حساب ساختگی `wcp-demo` و همان رمز موقت قابل آزمایش است.
`demo-a` عضویت دارد و درخواست `demo-b` با ۴۰۳ رد می‌شود.
Keycloak هنگام نخستین راه‌اندازی realm را وارد می‌کند. برای استفاده از کانتینر موجود، رمز همان realm را وارد کنید.

پس از پاسخ موفق endpoint کشف OIDC،
در ترمینالی که `WCP_DEMO_PASSWORD` تنظیم شده است، `npm run test:identity` را اجرا کنید.
قرارداد در [OpenAPI](packages/contracts/tenant-access.openapi.json) قرار دارد.

## PostgreSQL برای عضویت Tenant

در اجرای محلی، PostgreSQL روی `127.0.0.1:54329` در دسترس است. برای یک پایگاه دادهٔ تازه، دو رمز تصادفی تنظیم کنید و آن‌ها را برای همان volume حفظ کنید:

```sh
export WCP_POSTGRES_ADMIN_PASSWORD="$(openssl rand -hex 24)"
export WCP_POSTGRES_READER_PASSWORD="$(openssl rand -hex 24)"
docker compose -p wcp-postgres -f infrastructure/local/postgres/compose.yaml up -d --wait

docker compose -p wcp-postgres -f infrastructure/local/postgres/compose.yaml \
  exec -T postgres psql -U wcp_migrator -d wcp_tenant_access \
  -f /wcp/migrations/001-memberships.sql -f /wcp/demo.sql
```

برای جایگزینی اجرای فایل‌محور، سرویس Tenant Access را با تنظیمات زیر اجرا کنید:

```sh
export OIDC_ISSUER=http://127.0.0.1:8182/realms/wcp-local
export TENANT_DATABASE_URL="postgres://wcp_tenant_reader:$WCP_POSTGRES_READER_PASSWORD@127.0.0.1:54329/wcp_tenant_access"
npm run tenant-access
```

آزمون ذخیره‌ساز با `npm run test:postgres` و همان `TENANT_DATABASE_URL` اجرا می‌شود.

## مؤلفه‌های Storybook

در Storybook اکنون گروه‌های Data، Feedback، Forms، Operations و Overlay وجود دارند. ماژول‌های
`packages/web-components/{badge,card,alert}.js` عناصر مستقل را ثبت می‌کنند.
برای تم روشن و تاریک `packages/design-tokens/components.css` را اضافه کنید.
مستندات slot، CSS Parts، رویداد و کنترل‌ها در صفحهٔ Docs هر مؤلفه آمده است.

## SDK و تولید توکن‌ها

```sh
node examples/frontend/sdk-status.js
npm pack ./packages/sdk --dry-run
npm run build:tokens
npm run test:tokens
```

نمونهٔ SDK به‌صورت پیش‌فرض به Status روی `8180` وصل می‌شود و `WCP_API_URL` نشانی را تغییر می‌دهد. [راهنمای SDK](packages/sdk/README.md)

منبع توکن‌ها `packages/design-tokens/tokens.json` است. دستور تولید، فایل‌های `components.css`، `tokens.scss`، `tokens.js` و `tokens.ts` را از همین منبع می‌سازد. مقادیر پایه شامل تایپوگرافی، فاصله، شعاع، سایه، breakpoint و حرکت هستند. تم‌ها رنگ‌های معنایی را فراهم می‌کنند.

### فرم‌ها و Accordion

- `packages/web-components/button.js`: یک `<button>` بومی را در `<wcp-button>` قرار دهید. برای فرم از `type="submit"` و برای اقدام مستقل از `type="button"` استفاده کنید.
- `packages/web-components/text-field.js`: در `<wcp-text-field>` یک `label` در slot به نام `label` و `input` در slot پیش‌فرض قرار دهید. `for` و `id` را هماهنگ کنید. راهنما در slot به نام `hint` قرار می‌گیرد و با `aria-describedby` ارجاع داده می‌شود.
- `packages/web-components/accordion.js`: عنوان را در slot به نام `summary` و محتوا را در slot پیش‌فرض قرار دهید. وضعیت باز از `open` خوانده می‌شود و تغییر کاربر رویداد `wcp-toggle` را منتشر می‌کند.

نمونه‌های اجرا و دسترسی در بخش‌های Forms و Data در Storybook هستند.

### Select، Checkbox و Dialog

- `wcp-select` و `wcp-checkbox` کنترل بومی را در slot پیش‌فرض می‌گیرند. `label` و `hint` را در slotهای همنام قرار دهید و با `for` و `aria-describedby` به کنترل مرتبط کنید.
- در `wcp-dialog` از slotهای `heading` و `actions` و slot پیش‌فرض برای محتوا استفاده کنید. بازکردن با `showModal()` و بستن با `close(returnValue)` انجام می‌شود. مصرف‌کننده می‌تواند نتیجه را از `wcp-close` بخواند.
- نمونه‌های اجرا در گروه‌های Forms و Overlay قرار دارند.

## استفاده از Web Components در پروژه‌های دیگر

```sh
npm run build:web-components
npm pack ./dist/web-components
```

خروجی در `dist/web-components/` شامل ماژول‌های مستقل مرورگر و CSS تم است. مسیرهای HTML، frameworkهای وب، Flutter Web و Flutter WebView در [راهنمای ادغام](docs/integration/frontend-components.md) آمده‌اند. [ماتریس پوشش کاتالوگ](docs/integration/component-coverage.md)

### کنترل‌های فرم بومی در بستهٔ ۰٫۲٫۰

در بخش Forms برای Textarea، Radio Button، Slider، Date Picker، Input Number، Input Color و Toggle Switch نمونهٔ عملی وجود دارد. Fieldset در بخش Panel است. کنترل ورودی و label را به slotهای مستند بسپارید. Date Picker و Input Color از انتخاب‌گر بومی مرورگر استفاده می‌کنند.

### کاتالوگ مدیریتی در نسخهٔ ۰٫۳٫۰

در Storybook، `Data / Table / Users` و نمونهٔ فارسی آن سناریوی یکپارچهٔ جست‌وجو، مرتب‌سازی و صفحه‌بندی دادهٔ ساختگی را دارند. مثال‌های دیگر در بخش‌های Forms، Navigation، Overlay و Feedback قرار دارند. برای توزیع نسخهٔ تازه `npm run build:web-components` و `npm pack ./dist/web-components` را اجرا کنید.

### کاتالوگ ۰٫۴٫۰

Storybook شامل ۹۵ مؤلفه و ۲۲۹ Story است. ۹۳ مورد مرجع معادل اولیه دارند. برای جزئیات محدوده و مسیرهای مصرف به [ماتریس کاتالوگ](docs/integration/component-coverage.md) و [راهنمای ادغام](docs/integration/frontend-components.md) مراجعه کنید. بستهٔ نصب‌پذیر با `npm run build:web-components` و `npm pack ./dist/web-components` ساخته می‌شود.

### آزمون ادغام frameworkها

```sh
npm ci --prefix examples/frontend/frameworks
npm run test:frameworks
```

آزمون، مصرف بستهٔ Web Components در build مستقل Angular، React، Svelte و Vue را بررسی می‌کند. [راهنمای نمونه‌ها و پیش‌نمایش](examples/frontend/frameworks/README.md)

همان فرمان `npm run test:frameworks` نمونه‌های Angular AOT و React SSR را هم می‌سازد و می‌آزماید. پس از build، از پورت `6195` و مسیرهای `/angular-aot/` و `/react-ssr/` استفاده کنید.

برای نمونه‌های Next.js و Astro، وابستگی‌ها و فرمان آزمون جداگانه در [راهنمای ادغام frontend](docs/integration/frontend-components.md#nextjs-app-router-and-astro) ثبت شده‌اند.

## دموی مشتری و کاتالوگ API

مسیر اجرای زنده و مراحل ارائه در [راهنمای دموی مشتری](docs/integration/customer-demo.md) آمده است.
