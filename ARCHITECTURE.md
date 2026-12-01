# Architecture

مقصد WCP مجموعه‌ای از Microservices مستقل با مالکیت داده به تفکیک سرویس و قراردادهای HTTP/OpenAPI است. مرورگر از Web Components استفاده می‌کند و SDK اختیاری است.

اولین برش (WCP-001) وضعیت عملیاتی یک سرویس را از یک endpoint نسخه‌دار OpenAPI در مرورگر نمایش می‌دهد. نمایشگر یک API client یا منبع دادهٔ تزریق‌شده را مصرف می‌کند و Storybook با دادهٔ ثابت حالت‌های آن را نمایش می‌دهد. مقایسهٔ تصویری در Chrome روی خروجی استاتیک اجرا می‌شود. این مسیر دادهٔ Tenant ندارد. سرویس مستقل با Node.js 24 و `node:http` اجرا می‌شود. در توسعه، Vite درخواست هم‌مبدأ مرورگر را به سرویس مستقل هدایت می‌کند. [ADR 0001](docs/adr/0001-first-slice.md)

WCP-002 احراز هویت را به Keycloak و تصمیم عضویت را به سرویس مستقل Tenant Access می‌سپارد. Admin Portal از OIDC Authorization Code با PKCE استفاده می‌کند. سرویس با کلیدهای عمومی issuer از JWKS توکن را بررسی می‌کند و عضویت را از دادهٔ خودش می‌خواند. [ADR 0002](docs/adr/0002-oidc-tenant-access.md)

در WCP-003، سرویس Tenant Access می‌تواند از PostgreSQL متعلق به خودش با نقش فقط‌خواندنی استفاده کند. migration و دادهٔ ساختگی محلی از سرویس HTTP جدا اجرا می‌شوند. [ADR 0003](docs/adr/0003-postgres-memberships.md)

Badge، Card و Alert با Custom Elements بومی و Shadow DOM ارائه می‌شوند. توکن‌های CSS تم از مؤلفه‌ها جدا هستند و Storybook همان ماژول‌های قابل مصرف را بارگیری می‌کند.

SDK اختیاری شامل transport مبتنی بر Fetch و clientهای Status و Tenant Access است. Admin Portal توکن OIDC را در زمان درخواست به SDK می‌دهد. SDK توکن را روی مسیر عمومی Status نمی‌فرستد. APIهای HTTP از OpenAPI و بدون SDK نیز مصرف می‌شوند.

توکن‌های تم و مقادیر پایه از یک منبع JSON به CSS، SCSS، JavaScript و TypeScript تولید می‌شوند.

Button و Text Field کنترل‌های بومی را در light DOM فرم نگه می‌دارند. استایل بسته‌بندی‌شده در Shadow DOM اعمال می‌شود و ارسال فرم، FormData و اعتبارسنجی بومی حفظ می‌شوند. Accordion روی `details` و `summary` بومی ساخته شده است.

Select و Checkbox نیز کنترل‌های بومی را برای FormData و اعتبارسنجی در light DOM حفظ می‌کنند. Dialog از `dialog.showModal()` بومی برای رفتار مودال و بازگشت تمرکز استفاده می‌کند.

بستهٔ `@webnegah/web-components` ماژول‌های استاندارد ES و CSS ارائه می‌دهد. نقطهٔ ورود عمومی همهٔ عناصر موجود را ثبت می‌کند و مصرف‌کننده می‌تواند یک مؤلفه را جدا وارد کند. Flutter Web از DOM platform view و Flutter بومی روی سیستم‌های پشتیبانی‌شده از WebView استفاده می‌کند. [راهنمای ادغام](docs/integration/frontend-components.md)

Textarea، DatePicker، InputNumber، InputColor و Slider از قالب مشترک NativeField استفاده می‌کنند. ورودی‌ها در light DOM فرم می‌مانند و اعتبارسنجی، label و FormData بومی حفظ می‌شوند. Fieldset و RadioButton نیز از ساختار بومی فرم استفاده می‌کنند.

صفحه‌بندی و جست‌وجو به‌وسیلهٔ رویدادهای DOM به برنامهٔ مصرف‌کننده متصل می‌شوند و به منبع دادهٔ مشخصی وابسته نیستند. Table ورودی داده‌ای را به‌صورت متن رندر می‌کند. ConfirmDialog و Drawer بر رفتار مودال بومی Dialog تکیه دارند.

مؤلفه‌های جدید در گروه‌های فرم، داده، پنل، overlay، منو، رسانه و ابزارهای DOM تفکیک شده‌اند. بستهٔ مرورگر entrypoint عمومی و subpath دارد. عناصر از slotها و رویدادهای استاندارد استفاده می‌کنند و منبع داده، اجرای فرمان یا مقصد upload در برنامهٔ میزبان تعیین می‌شود.

نمونه‌های framework در workspace نمونه وابستگی و lockfile جداگانه دارند. build آن‌ها بستهٔ تولیدشدهٔ مرورگر را مصرف می‌کند و Web Components وابستگی runtime به framework ندارد.

نمونهٔ Angular AOT با Angular application builder و strictTemplates ساخته می‌شود. در React SSR، Node.js ابتدا light DOM را تولید می‌کند و browser همان عنصر را hydrate و سپس ثبت می‌کند.

نمونهٔ Next.js با App Router و رندر پویا و نمونهٔ Astro با خروجی استاتیک ساخته می‌شوند. هردو از بستهٔ مستقل از طریق وابستگی فایل محلی استفاده می‌کنند و ثبت Custom Element را به مرورگر می‌سپارند.

نمونهٔ Blazor Interactive Server از رندر اولیهٔ ASP.NET Core و JS interop استفاده می‌کند. C# دادهٔ AutoComplete را پس از رندر تعاملی به property عنصر می‌دهد و رویداد DOM را دریافت می‌کند. فرآیند ساخت نمونه، ماژول و تم را از توزیع موجود Web Components برمی‌دارد.

نمونهٔ Nuxt با Nitro و preset سرور Node.js اجرا می‌شود. Vue پیشوند `wcp-` را در کامپایل قالب به‌عنوان Custom Element می‌شناسد و پس از mount، ماژول مرورگری AutoComplete را وارد می‌کند.

نمونهٔ مستقل Blazor WebAssembly خروجی استاتیک دارد و C# در مرورگر اجرا می‌شود. اسکریپت آماده‌سازی، بستهٔ مرورگر و اتصال رویداد نمونهٔ Interactive Server را برای خروجی WebAssembly کپی می‌کند.

کاتالوگ API در Admin Portal توسعه از قراردادهای OpenAPI مخزن و مسیرهای پروکسی موجود استفاده می‌کند. اجرای عملیات محافظت‌شده از همان نشست OIDC پنل انجام می‌شود.

سرویس Demo Operations مالک SQLite محلی خود است و API مستقل مدیریت پروفایل، نقش، ACL منبع، OTP و صندوق پیام را دارد. توکن JWT موجود به یک subject نگاشت می‌شود. مدیر از تنظیمات سرویس تعریف می‌شود و subject کاربران برای مجوز خواندن به پروفایل فعال و نقش وصل می‌شود. تصمیم ACL و دسترسی مستقیم از یک تابع استفاده می‌کنند. صدور OTP و تحویل به صندوق، و همچنین مصرف کد و حذف پیام، در تراکنش واحد انجام می‌شوند. صندوق محلی فقط گیرندهٔ `example.test` دارد.

دموی Angular روی همان مبدأ Admin Portal از callback مجاز Keycloak استفاده می‌کند. بازگشت Angular با مقدار ثابت در وضعیت OIDC انجام می‌شود. دریافت OTP، تأیید آن و عملیات کاربران و ACL از API دمو انجام می‌شوند. نمونه از فایل‌های build بستهٔ Web Components استفاده می‌کند.
