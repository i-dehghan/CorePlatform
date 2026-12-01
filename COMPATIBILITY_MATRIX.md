# Compatibility Matrix

| Surface | Environment | Evidence |
| --- | --- | --- |
| Storybook build | Node.js 24.22.3، npm 11.19.1 | ساخت استاتیک موفق |
| Web Component | Google Chrome محلی | دوازده آزمون مؤلفه در Playwright روی Storybook استاتیک، شامل پنج مقایسهٔ تصویری با Chrome 158.0.8127.88 روی Linux |
| HTTP client | Node.js 24.22.3 | پاسخ‌های تزریق‌شده و HTTP واقعی |
| HTTP endpoint | Node.js 24.22.3 | آزمون 200، 503، 404 و 405 روی loopback |
| Admin Portal | Google Chrome روی Linux | مسیر سرتاسری از مرورگر تا HTTP واقعی |
| مصرف‌کننده‌های framework و مرورگرهای دیگر | در برنامه | آزمون سازگاری اجرا نشده است |
| Tenant Access | Node.js 24.22.3 | درخواست HTTP واقعی و آزمون توکن امضاشده، issuer، audience، نوع توکن، انقضا و جداسازی Tenant |
| ورود و خروج OIDC | Keycloak 26.8.2، Chrome روی Linux | ورود با PKCE، عضویت ۲۰۰، رد Tenant دیگر با ۴۰۳ و خروج |
| ذخیره‌سازی عضویت | PostgreSQL 17.12 و Node.js 24.22.3 | دو اجرای migration و seed، مجوز فقط‌خواندنی و آزمون سرتاسری Keycloak تا PostgreSQL |
| SDK | Node.js 24.22.3 و Chrome روی Linux | آزمون transport، نمونهٔ HTTP و مسیر Admin Portal تا PostgreSQL |
| Design Tokens | Node.js، Sass و TypeScript | بازتولید CSS/SCSS/JS/TS، کامپایل SCSS و بررسی TypeScript |
| Button، Text Field و Accordion | Chrome روی Linux | ارسال فرم و FormData، اعتبارسنجی بومی، رفتار صفحه‌کلید، axe و سه تصویر مرجع |
| Select، Checkbox و Dialog | Chrome روی Linux | اعتبارسنجی و FormData، Escape و بازگشت تمرکز، axe و سه تصویر مرجع |
| توزیع مستقل Web Components | Chrome روی Linux، HTML بدون framework | بارگیری بسته، Breadcrumb، separator و progress به همراه تغییر مقدار |
| React 19.3.1 | Chrome روی Linux | ساخت Vite، تنظیم property آرایه و رویداد DOM |
| Vue 3.5.46 | Chrome روی Linux | ساخت SFC، تنظیم property آرایه و رویداد DOM |
| Svelte 5.59.2 | Chrome روی Linux | ساخت Svelte، تنظیم property آرایه و رویداد DOM |
| Angular 21.2.26 | Chrome روی Linux | اجرای JIT با Vite و build مستقل AOT با Angular application builder و strictTemplates |
| React SSR 19.3.1 | Node.js و Chrome روی Linux | HTML سرور بدون JavaScript، hydration بدون جایگزینی عنصر و رویداد انتخاب |
| Next.js 16.4.6 App Router | Node.js 24.22.3 و Chrome روی Linux | مسیر پویا، HTML اولیه بدون JavaScript و تعامل روی همان عنصر پس از hydration |
| Astro 7.4.13 | Node.js 24.22.3 با WASI و Chrome روی Linux | build استاتیک، HTML اولیه و ثبت و دریافت رویداد در مرورگر |
| Blazor Interactive Server | .NET SDK 10.0.115، ASP.NET Core 10.0.15 و Chrome روی Linux | HTML اولیه بدون JavaScript و انتقال انتخاب صفحه‌کلید به C# |
| Nuxt 4.7.0 SSR | Nitro 2.14.0، Vue 3.5.46، Node.js 24.22.3 و Chrome روی Linux | HTML اولیه، حفظ عنصر در hydration و انتخاب صفحه‌کلید |
| Blazor WebAssembly مستقل | .NET SDK 10.0.115، بستهٔ Blazor 10.0.15 و Chrome روی Linux | خروجی استاتیک، بارگیری runtime در مرورگر و انتقال انتخاب به C# |
| Blazor Interactive Auto | در برنامه | آزمون مستقل ثبت نشده است |
| Flutter Web | Flutter 3.50.1 و Chrome روی Linux | ساخت موفق و نمایش ProgressBar با بستهٔ 0.4.0 |
| Flutter WebView | نمونهٔ Dart | آزمون build و دستگاه مقصد هنوز ثبت نشده است |
| هشت کنترل بومی WCP-006f | Chrome روی Linux | FormData، اعتبارسنجی، کلیدهای جهت و Space، axe و هشت مقایسهٔ تصویری |
| اولویت‌های مدیریت WCP-006g | Chrome روی Linux | فیلتر و مرتب‌سازی و صفحه‌بندی، رویداد DOM، صفحه‌کلید، FormData و RTL |
| کاتالوگ WCP-006h | Chrome روی Linux، بستهٔ 0.4.0 | ثبت ۵۵ عنصر بیرون از Storybook، رندر RTL و تم تاریک، رفتارهای اصلی و آزمون هدفمند axe |
| کاتالوگ API و پنل دمو | Chrome روی Linux، Keycloak و PostgreSQL محلی | اجرای HTTP، دریافت OpenAPI، ورود و خروج و پاسخ‌های ۲۰۰ و ۴۰۳ عضویت Tenant |
| عملیات دموی مدیر | Node.js 24 و Chrome روی Linux، Keycloak محلی، SQLite | گردش‌کار پروفایل، نقش، ACL، OTP، صندوق ایمیل با Yekan فارسی و RTL |
| دموی Angular AOT | Angular 21 و Chrome روی Linux، Keycloak و Demo Operations محلی | InputOtp، Table، ورود با OTP دمو و درخواست‌های واقعی ACL |
