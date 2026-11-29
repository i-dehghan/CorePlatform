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
