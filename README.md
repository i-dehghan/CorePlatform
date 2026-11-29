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
