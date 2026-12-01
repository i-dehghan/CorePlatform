# Customer demo

## اجرای دمو

در محیط توسعهٔ محلی، Admin Portal را با مبدأ Status و Tenant Access فعال اجرا کنید. تنظیمات Keycloak و پایگاه داده در [README](../../README.md) آمده‌اند.

1. [کاتالوگ API](http://127.0.0.1:5175/apps/admin-portal/api-catalog.html) را باز کنید. روی «اجرای درخواست وضعیت» بزنید و پاسخ ۲۰۰، JSON و شناسهٔ درخواست را نشان دهید.
2. قرارداد OpenAPI وضعیت و نمونهٔ cURL را باز کنید. برای مسیر ورود، سند OIDC Discovery را نشان دهید.
3. با «پنل دمو» به صفحهٔ عضویت بروید. با کاربر محلی `wcp-demo` و رمز تعیین‌شده در محیط توسعه از طریق Keycloak وارد شوید.
4. `demo-a` را بررسی کنید. API پاسخ ۲۰۰ و نقش `member` را برمی‌گرداند. سپس `demo-b` را بررسی کنید تا پاسخ ۴۰۳ و پیام رد دسترسی نمایش داده شود.
5. از نشست خارج شوید و به کاتالوگ برگردید. قرارداد عضویت و نمونهٔ cURL نشان می‌دهند مصرف‌کنندهٔ مستقل چطور همان عملیات را با access token خودش انجام می‌دهد.
6. [Storybook مؤلفه‌ها](http://127.0.0.1:6006/) را برای نمایش Web Components باز کنید.

## عملیات کاربران، نقش‌ها و پیام‌رسانی

برای اجرای سرویس جداگانه در توسعه، این دستورها را در یک ترمینال از ریشهٔ مخزن اجرا کنید. شناسهٔ مدیر نمونه همان subject کاربر `wcp-demo` در realm محلی است.

```sh
umask 077
mkdir -p "$HOME/.local/state/wcp-demo"
test -s "$HOME/.local/state/wcp-demo/otp-key" ||
  openssl rand -hex 32 > "$HOME/.local/state/wcp-demo/otp-key"
export OIDC_ISSUER=http://127.0.0.1:8182/realms/wcp-local
export WCP_DEMO_TENANT=demo-a
export WCP_DEMO_ADMIN_SUBJECT=da71a128-270b-43a8-a491-df937fed6d16
export WCP_DEMO_DATABASE="$HOME/.local/state/wcp-demo/state.sqlite"
export WCP_DEMO_OTP_KEY="$(cat "$HOME/.local/state/wcp-demo/otp-key")"
npm run demo-operations
```

1. در [پنل دمو](http://127.0.0.1:5175/apps/admin-portal/tenant-access.html#demo-operations) وارد شوید و یک نقش بسازید.
2. پروفایل کاربر Tenant را با `sub` یک حساب OIDC ثبت کنید و نقش بدهید. برای پیش‌نمایش می‌توانید یک شناسهٔ آزمایشی مانند `demo-reader` ثبت کنید. ایجاد پروفایل در پنل، حساب ورود جدید در Keycloak ایجاد نمی‌کند.
3. نقش را به منبع `reports` وصل کنید. در «بررسی ACL» همان شناسه را برای `reports` و `payroll` امتحان کنید. برای درخواست واقعی `GET /resources/{resource}` از access token همان کاربر استفاده کنید. توکن کاربر باید از issuer و audience پیکربندی‌شده آمده باشد.
4. از فرم «صدور OTP» کد بگیرید. صندوق محلی را بخوانید، کد را در «تأیید OTP» وارد کنید و بار دوم رد شدن را مشاهده کنید. کد ۵ دقیقه اعتبار دارد، سقف خطا ۵ و فاصلهٔ صدور مجدد ۳۰ ثانیه است. صدور مجدد کد قبلی را باطل می‌کند.
5. ایمیل فارسی به `demo@example.test` بفرستید، سپس صندوق را بخوانید و گیرنده، موضوع و متن تحویل‌شده را نشان دهید. این صندوق آزمایشگاهی فقط آدرس‌های `example.test` را می‌پذیرد. تحویل بیرونی و اتصال SMTP در این برش انجام نشده‌اند.
6. [کاتالوگ API](http://127.0.0.1:5175/apps/admin-portal/api-catalog.html) قرارداد OpenAPI و نمونهٔ درخواست OTP را نشان می‌دهد.

`npm test` مسیر HTTP، دسترسی JWT، پایداری، مصرف یک‌باره و محدودیت‌های OTP را اجرا می‌کند. برای آزمون مرورگری، پس از راه‌اندازی پنل، Keycloak و سرویس عملیات، `npm run test:demo-operations` را با متغیر محیطی `WCP_DEMO_PASSWORD` اجرا کنید.

فونت نصب‌شدهٔ B Yekan در اولویت است. در صورت نبود آن، پنل نسخهٔ Yekan دارای مجوز OFL را بارگیری می‌کند. مجوز همراه فایل فونت آمده است. [منبع فونت](https://github.com/DediData/Yekan-Font)

## دموی Angular

از ریشهٔ مخزن `npm run build:angular-demo` را اجرا کنید. در نصب تازه ابتدا `npm ci` و `npm ci --prefix examples/frontend/frameworks` لازم‌اند. سپس با اجرای پنل روی پورت ۵۱۷۵، سرویس عملیات روی ۸۱۸۳ و Keycloak روی ۸۱۸۲، [دموی Angular](http://127.0.0.1:5175/examples/frontend/frameworks/dist/angular-demo/) را باز کنید. Storybook روی ۶۰۰۶ نمونه‌های همان InputOtp و Table را نمایش می‌دهد.

1. روی «ورود با Keycloak» بزنید. نام کاربری `wcp-demo` پیش‌پر می‌شود. در صورت ذخیرهٔ قبلی رمز برای همین مبدأ، مدیر رمز مرورگر می‌تواند آن را پر کند.
2. بعد از بازگشت از Keycloak، Angular خودکار کد همان challenge را از صندوق محلی می‌خواند، در InputOtp نمایش می‌دهد و به سرور برای تأیید می‌فرستد. دکمهٔ «دریافت کد و ورود» برای تلاش مجدد در دسترس است.
3. کاربران Tenant را در Table ببینید. برای افزودن مجوز، نقش و شناسهٔ منبع را وارد کنید. همان مجوز از فهرست حذف می‌شود. ایجاد پروفایل و نقش از پنل دمو انجام می‌شود.
4. با متغیر `WCP_DEMO_PASSWORD`، فرمان `npm run test:angular-demo` را اجرا کنید. برای درخواست OTP مجدد، فاصلهٔ ۳۰ ثانیهٔ سرور را رعایت کنید.

این گردش‌کار برای ارائهٔ محلی است. Keycloak احراز هویت مدیر را انجام می‌دهد و OTP از صندوق همان دمو پر می‌شود.

دموی Angular برای ارائه روی دسکتاپ و موبایل چیدمان جداگانه دارد و پس از ورود، تعداد کاربران، نقش‌ها و مجوزها را از دادهٔ واقعی نشان می‌دهد.

### پورت‌های ارائه

| بخش | پورت | داده |
| --- | --- | --- |
| Angular و Admin Portal | 5175 | پروکسی API مرورگر |
| Storybook | 6006 | Sidebar، Menu، Button، InputOtp و Table |
| Keycloak | 8182 | نشست و احراز هویت |
| Tenant Access | 8181 | عضویت از PostgreSQL |
| PostgreSQL | 54329 | جدول‌های subjects، tenants و memberships |
| Demo Operations | 8183 | کاربران دمو، نقش‌ها، ACL، OTP و صندوق از SQLite محلی |

برای نمایش نحوهٔ ایجاد PostgreSQL، از دستورهای Compose و migration در [راهنمای راه‌اندازی](../../README.md#postgresql-برای-عضویت-tenant) استفاده کنید. فایل migration [اینجاست](../../services/tenant-access/migrations/001-memberships.sql). SQLite سرویس عملیات هنگام شروع از مسیر `WCP_DEMO_DATABASE` باز می‌شود و به پورت جداگانه نیاز ندارد.

## مرجع تعاملی API

در [کاتالوگ API](http://127.0.0.1:5175/apps/admin-portal/api-catalog.html)، با نام، مسیر یا متد جست‌وجو کنید. صفحهٔ هر عملیات، پارامترهای مسیر، سربرگ‌ها، بدنهٔ درخواست، فیلدهای پاسخ، خطاهای مستند و نمونهٔ cURL را از قراردادهای مخزن نمایش می‌دهد. مقدار نمونهٔ شناسه‌ها و `ACCESS_TOKEN` را هنگام اجرا با دادهٔ محیط خود جایگزین کنید. درخواست Status از خود کاتالوگ اجرا می‌شود. برای عملیات نیازمند نشست، از پنل دمو یا نمونهٔ cURL با توکن معتبر استفاده کنید.
