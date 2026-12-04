# Project Status — WebNegah Core Platform

## وضعیت فعلی

- مخزن `i-dehghan/CorePlatform` و شاخهٔ `feature/platform-mvp`. مبنای کار این مرحله commit `acd7b32` است.
- نسخهٔ توسعه شامل دو سرویس مستقل Status و Tenant Access، Keycloak، PostgreSQL، صفحه‌های Status و Tenant در Admin Portal و ۹۵ Web Component در Storybook است.
- آمادگی تولید ارزیابی نشده است. جزئیات هر برش در ادامه ثبت شده‌اند.

## Status conventions
- **Planned:** described only.
- **Implemented:** source code present.
- **Tested:** test commands executed with reported results.
- **Production ready:** independently verified via security and operational criteria.

Do not treat external claims of an existing MVP as proof that this repository contains it.

## WCP-001 — وضعیت کار روی feature/platform-mvp

مبنای بررسی commit `1b60f40` است. در آن بازبینی فقط چهار سند وجود داشت و manifest، کد، ADR و آزمون وجود نداشت.

- **پیاده‌سازی‌شده:** Web Component وضعیت سرویس، توکن‌های CSS، پنج Story، قرارداد OpenAPI 3.1، سرویس مستقل Node.js برای `GET /v1/status` و صفحهٔ وضعیت Admin Portal با client مرورگر دارای timeout.
- **آزموده‌شده:** `npm test` با Node.js 24.22.3، پنج آزمون موفق شامل client و مسیرهای HTTP واقعی. `npm run build-storybook` با Storybook 10.6.9 و Vite 8.4.0، موفق با هشدار اندازهٔ chunk. `npm run test:browser` در Google Chrome، هشت آزمون موفق در اجرای نهایی، شامل پنج سناریو با axe، دو مقایسهٔ تصویری در Linux و یک آزمون سرتاسری Admin Portal تا سرویس.
- **در برنامه:** بررسی سازگاری frameworkها باقی مانده است. وضعیت WCP-002 در بخش بعد ثبت شده است.
- **آمادگی تولید:** ارزیابی نشده است.

## WCP-002 — ورود OIDC و کنترل عضویت Tenant

- **پیاده‌سازی‌شده:** Keycloak محلی، ورود و خروج Admin Portal با Authorization Code و PKCE، سرویس مستقل Tenant Access، قرارداد OpenAPI و دادهٔ ساختگی عضویت. سرویس، شناسهٔ موضوع و دسترسی به Tenant را سمت سرور بررسی می‌کند.
- **آزموده‌شده:** `npm test` با ۷ آزمون موفق، شامل امضای JWT و جداسازی دو Tenant. ساخت Storybook موفق با هشدار اندازهٔ chunk. `npm run test:browser` با ۸ آزمون موفق در Chrome روی Linux. `npm run test:identity` با ۱ آزمون موفق روی Keycloak 26.8.2 شامل ورود PKCE، پاسخ‌های ۲۰۰ و ۴۰۳ و خروج.
- **در برنامه:** مدیریت قابل‌تغییر اعضا و نقش‌ها در WCP-003. انتخاب ذخیره‌ساز و مسیر عملیاتی تولید باز هستند.
- **آمادگی تولید:** ارزیابی نشده است. تنظیمات Compose برای اجرای توسعه روی loopback هستند.

## WCP-003a — ذخیره‌سازی عضویت در PostgreSQL

- **پیاده‌سازی‌شده:** migration محلی subject، Tenant و عضویت، دادهٔ ساختگی، نقش فقط‌خواندنی و repository دارای query پارامتری. قرارداد endpoint عضویت حفظ شد. حالت قبلی ورودی فایل همچنان قابل انتخاب است.
- **آزموده‌شده:** migration و seed دوبار روی PostgreSQL 17.12 اجرا شدند. اجرای دوم رکورد تازه‌ای نساخت. `npm test` با ۷ آزمون و `npm run test:postgres` با ۱ آزمون موفق بود. `npm run test:identity` با ۱ آزمون موفق، مسیر Chrome، Keycloak، HTTP و PostgreSQL را پوشش داد.
- **در حال اجرا:** PostgreSQL روی `54329`، Tenant Access روی `8181`، Keycloak روی `8182` و Admin Portal روی `5175`.
- **در برنامه:** API مدیریت کاربران، Tenant، پروژه و عضویت، RBAC و معیارهای آمادگی تولید.

## WCP-006a — گسترش Storybook

- **پیاده‌سازی‌شده:** Badge، Card و Alert، توکن‌های CSS تم و ۱۱ Story جدید. فهرست زنده روی `6006` چهار مؤلفه و ۱۶ Story دارد. فایل‌های مؤلفه در `packages/web-components/` و داستان‌ها در `apps/storybook/` قرار دارند.
- **آزموده‌شده:** ساخت استاتیک موفق همراه با هشدار اندازهٔ چند chunk. `npm run test:browser` با ۱۳ آزمون موفق در Chrome روی Linux، شامل axe، صفحه‌کلید، بررسی رویداد و مقایسه با تصاویر مرجع ذخیره‌شده.
- **در برنامه:** سایر گروه‌های مؤلفه، توکن‌های JSON و خروجی‌های SCSS، JS و TS، آزمون مرورگرها و مثال‌های framework.

## WCP-005a و WCP-006b — SDK و توکن‌های قابل‌حمل

- **پیاده‌سازی‌شده:** بستهٔ `@webnegah/core-sdk` برای Status و عضویت Tenant، مصرف در Admin Portal، نمونهٔ اجرایی و تولید چهار خروجی توکن از JSON.
- **آزموده‌شده:** ۱۰ آزمون Node.js، ۱۳ آزمون مرورگر، یک آزمون واقعی OIDC تا PostgreSQL از طریق SDK، بررسی بازتولید توکن، کامپایل SCSS و TypeScript و dry run بسته‌بندی npm. نمونهٔ SDK پاسخ `healthy` از سرویس زنده دریافت کرد.
- **در برنامه:** سایر عملیات SDK، نمونه‌های ادغام frameworkها، کاتالوگ باقی‌مانده و انتشار بسته. آمادگی تولید ارزیابی نشده است.

## WCP-006c — فرم‌ها و Accordion

- **پیاده‌سازی‌شده:** Button و Text Field با کنترل‌های بومی و Accordion با `details` و `summary`. در فهرست زندهٔ Storybook روی `6006` اکنون ۷ مؤلفه و ۲۷ Story وجود دارد.
- **آزموده‌شده:** ساخت استاتیک موفق با هشدار اندازهٔ chunk. هر ۱۹ آزمون مرورگر در اجرای نهایی موفق بودند. ۶ آزمون جدید شامل رفتار فرم، اعتبارسنجی، رویداد، صفحه‌کلید، axe و سه تصویر مرجع فارسی RTL با تم تاریک. ۱۰ آزمون Node.js و بررسی تولید توکن موفق بودند.
- **در برنامه:** سایر کنترل‌های فرم، ناوبری، overlay و مؤلفه‌های کسب‌وکار.

## WCP-006d — Select، Checkbox و Dialog

- **پیاده‌سازی‌شده:** سه Web Component و ۹ Story، شامل نمونهٔ فارسی RTL با تم تاریک. فهرست زنده روی `6006` ده مؤلفه و ۳۶ Story دارد.
- **آزموده‌شده:** ساخت استاتیک موفق با هشدار اندازهٔ chunk. ۲۵ آزمون Chrome در دو اجرای جداگانه موفق بودند. ۶ آزمون جدید برای ارسال و اعتبارسنجی فرم، Escape و بازگشت تمرکز Dialog، axe و مقایسه با سه تصویر مرجع موفق بودند. ۱۰ آزمون Node.js و بررسی توکن موفق بودند.
- **در برنامه:** سایر کنترل‌های فرم، ناوبری و مؤلفه‌های کسب‌وکار.

## WCP-006e — کاتالوگ مرجع و بستهٔ مستقل مرورگر

- **پیاده‌سازی‌شده:** Breadcrumb، Divider و ProgressBar، بستهٔ ESM/CSS، صفحهٔ HTML مستقل و نمونه‌های Dart برای Flutter Web و Flutter WebView. فهرست زنده روی `6006` شامل ۱۳ مؤلفه و ۴۴ Story است.
- **آزموده‌شده:** ساخت Storybook و بسته‌بندی dry run موفق بودند. هر ۱۰ آزمون Node.js، بررسی توکن و ۵ آزمون هدفمند روی Chrome موفق بودند. آزمون‌های Chrome صفحهٔ HTML، وضعیت نامعین ProgressBar، axe و سه تصویر مرجع را پوشش می‌دهند.
- **در برنامه:** تکمیل پوشش ۸۱ مورد دیگر از فهرست مرجع، بررسی Flutter روی مقصد و ماتریس frameworkها. ۱۲ معادل اولیهٔ مرجع و یک مؤلفهٔ اختصاصی WCP در دسترس‌اند.

## WCP-006f — کنترل‌های فرم و Fieldset

- **پیاده‌سازی‌شده:** Textarea، RadioButton، Slider، DatePicker، InputNumber، InputColor، ToggleSwitch و Fieldset. هر مؤلفه سه Story دارد. بستهٔ `@webnegah/web-components` به `0.2.0` رسید و فهرست زندهٔ Storybook شامل ۲۱ مؤلفه و ۶۸ Story است.
- **آزموده‌شده:** ساخت استاتیک موفق با هشدار اندازهٔ chunk، ۱۰ آزمون Node.js و بررسی توکن موفق. ۲۱ آزمون هدفمند Chrome در اجرای نهایی موفق بودند، شامل دادهٔ فرم، اعتبارسنجی، رفتار صفحه‌کلید، axe، مقایسهٔ تصویری و مصرف بسته در HTML مستقل. tarball واقعی npm ساخته شد.
- **در برنامه:** ۷۳ مورد فهرست مرجع و برابری کامل قابلیت‌ها. DatePicker و InputColor در نسخهٔ فعلی از کنترل بومی مرورگر استفاده می‌کنند.

## WCP-006g — اولویت‌های مدیریت و ادامهٔ کاتالوگ

- **پیاده‌سازی‌شده:** AutoComplete، Paginator، Table، Tabs، Toolbar، Sidebar، Menu، Toast، ConfirmDialog، Drawer، InputPassword، InputOtp و MultiSelect. سپس Tooltip، ToggleButton، Tag، Avatar، Skeleton و ProgressSpinner اضافه شدند. فهرست زندهٔ Storybook ۴۰ مؤلفه و ۱۱۹ Story دارد. نسخهٔ بستهٔ Web Components به `0.3.0` رسید.
- **آزموده‌شده:** ساخت استاتیک موفق بود. سناریوی کاربران در Chrome شامل فیلتر، مرتب‌سازی قبل از صفحه‌بندی، حالت خالی، حالت بارگذاری و تصویر RTL با تم تاریک است. ۱۴ آزمون اولویت‌دار و ۴ آزمون مرحلهٔ بعدی در Chrome موفق بودند. هر ۱۰ آزمون Node.js، بررسی توکن و بسته‌بندی npm نیز موفق بودند. Flutter Web 3.50.1 ساخته شد و Chrome عنصر ProgressBar را با مقدار ۴۵ با بستهٔ 0.3.0 نمایش داد. Flutter بومی هنوز آزمون دستگاه ندارد.
- **محدوده:** پیاده‌سازی‌های فعلی معادل اولیه‌اند. InputPassword نمایش یا پنهان‌سازی مقدار را فراهم می‌کند، InputOtp از یک ورودی بومی با autofill استفاده می‌کند و MultiSelect یک listbox بومی است. ۵۵ مورد مرجع باقی مانده‌اند.

## WCP-006h — پوشش اولیهٔ کاتالوگ مرجع

- **پیاده‌سازی‌شده:** ۵۵ مورد باقی‌مانده، ۱۱۰ Story جدید و راهنمای هر مورد. Storybook زنده روی `6006` اکنون ۹۵ مؤلفه، ۲۲۹ Story و ۹۵ صفحهٔ Docs دارد. هر ۹۳ مورد مرجع معادل اولیه دارد.
- **آزموده‌شده:** ساخت استاتیک Storybook موفق با هشدار اندازهٔ چند chunk. هر ۱۳۵ آزمون Chrome در دو اجرا گذشت، شامل ۷۱ آزمون کاتالوگ جدید و ۶۴ آزمون رگرسیون. هر ۱۰ آزمون Node.js و بررسی توکن نیز موفق بودند. tarball نسخهٔ `0.4.0` ساخته و در پروژهٔ موقت نصب شد. هر ۵۵ مسیر import و ثبت عناصر در HTML مستقل بررسی شدند. Flutter Web 3.50.1 روی Chrome با همین بسته ProgressBar را نمایش داد.
- **محدوده:** پوشش اولیهٔ کاتالوگ به معنی برابری تمام APIها و رفتارهای PrimeNG نیست. Flutter بومی و buildهای جداگانهٔ frameworkهای وب همچنان در ماتریس سازگاری باز هستند.

## WCP-007a — آزمون مصرف در چهار framework وب

- **پیاده‌سازی‌شده:** چهار نمونهٔ مستقل در `examples/frontend/frameworks/` و فرمان `npm run test:frameworks`. هر نمونه داده را به AutoComplete می‌دهد و رویداد انتخاب را برای به‌روزرسانی UI خودش مصرف می‌کند.
- **آزموده‌شده:** build نمونه‌ها با Vite 8.4.0 و چهار آزمون Chrome روی Linux موفق بود. React 19.3.1، Vue 3.5.46، Svelte 5.59.2 و Angular 21.2.26 در ماتریس ثبت شدند. ۱۰ آزمون Node.js هم گذشتند. Angular با JIT اجرا شد و Vite دربارهٔ اندازهٔ فایل نمونهٔ Angular هشدار داد.
- **در برنامه:** Angular AOT، SSR، مرورگرهای دیگر، frameworkهای دیگر و Flutter بومی.

## WCP-007b — Angular AOT و React SSR

- **پیاده‌سازی‌شده:** نمونهٔ Angular با application builder رسمی و `strictTemplates`. نمونهٔ React رندر HTML در Node.js و hydration در مرورگر را اجرا می‌کند. در SSR، ثبت Custom Element سمت مرورگر انجام می‌شود.
- **آزموده‌شده:** `npm run test:frameworks` با ۸ آزمون موفق در Chrome روی Linux، شامل build AOT، انتخاب از AutoComplete، دریافت HTML با JavaScript غیرفعال و حفظ همان عنصر بعد از hydration. `npm test` با ۱۰ آزمون و بررسی توکن موفق بود. Angular runtime نسخهٔ 21.2.26 و ابزار build نسخهٔ 21.2.31 استفاده شدند.
- **گزارش وابستگی:** بررسی runtime نمونه‌ها صفر مورد گزارش کرد. پس از اصلاح‌های سازگار، ۱۶ هشدار متوسط در ابزار ساخت CLI باقی ماندند. build نمونهٔ JIT هنوز هشدار اندازهٔ chunk دارد.
- **در برنامه:** SSR در Next.js و Nuxt، Astro، Blazor، آزمون Flutter بومی و مرورگرهای دیگر.

## WCP-007c — Next.js App Router و Astro

- **پیاده‌سازی‌شده:** نمونهٔ Next.js با مسیر SSR پویا و ثبت مرورگری، نمونهٔ Astro با خروجی استاتیک، lockfile مستقل و فرمان تکرارپذیر `npm run test:web-frameworks`.
- **آزموده‌شده:** Next.js 16.4.6 و Astro 7.4.13 با بستهٔ محلی `0.4.0` ساخته شدند. چهار آزمون Chrome و پنج آزمون رگرسیون Storybook و بسته روی Linux گذشتند. HTML اولیه با JavaScript غیرفعال قابل دریافت بود و پس از فعال‌سازی، همان عنصر انتخاب کاربر را گزارش کرد. هر ۱۰ آزمون Node.js و بررسی توکن نیز موفق بودند.
- **محیط اجرا:** پیش‌نمایش Next.js روی `6197` و Astro روی `6198` فعال‌اند. Astro در این نمونه از WASI استفاده می‌کند، چون کامپایلر بومی روی ماشین آزمون با Illegal instruction متوقف شد. Node.js هشدار آزمایشی WASI را گزارش کرد. نصب نهایی هر دو workspace صفر مورد audit گزارش کرد.
- **در برنامه:** Nuxt، Blazor، Flutter بومی و مرورگرهای دیگر.

## WCP-007d — Blazor Interactive Server

- **مبنای کار:** شاخهٔ `feature/platform-mvp` و commit محلی `cc5bb73`.
- **پیاده‌سازی‌شده:** نمونهٔ مستقل `examples/frontend/blazor/`، آماده‌سازی دارایی‌ها از بستهٔ مرورگر 0.4.0، فرمان ساخت و تنظیم Playwright. رندر اولیه از ASP.NET Core و تبادل رویداد با C# از JS interop انجام می‌شود.
- **آزموده‌شده:** `npm run test:blazor` با .NET SDK 10.0.115، ASP.NET Core 10.0.15 و Chrome روی Linux. دو آزمون برای HTML بدون JavaScript و دو انتخاب متوالی با صفحه‌کلید موفق بودند.
- **در برنامه:** Nuxt، Blazor WebAssembly و Interactive Auto، Flutter بومی و مرورگرهای دیگر. آمادگی تولید ارزیابی نشده است.

## WCP-007e — Nuxt SSR

- **پیاده‌سازی‌شده:** نمونهٔ مستقل `examples/frontend/nuxt/` با Nuxt 4.7.0، Nuxt Nitro 2.14.0، Vue 3.5.46، lockfile و مصرف بستهٔ مرورگر 0.4.0. فرمان `npm run test:web-frameworks` نمونهٔ Nuxt را هم می‌سازد و آزمون می‌کند.
- **آزموده‌شده:** build خروجی Node.js و شش آزمون Playwright برای Nuxt، Next.js و Astro با Chrome روی Linux موفق بودند. آزمون Nuxt، HTML بدون JavaScript، حفظ عنصر در hydration و دریافت انتخاب صفحه‌کلید در Vue را بررسی کرد. ۱۰ آزمون Node.js و بررسی توکن‌ها نیز موفق بودند.
- **گزارش ابزار:** build دربارهٔ گزینهٔ منسوخ‌شدهٔ sourcemap هشدار داد. npm audit، ۹ هشدار متوسط در زنجیرهٔ وابستگی نمونه گزارش کرد که به یک advisory در minimatch می‌رسند. اصلاح پیشنهادی npm نیاز به تغییر نسخهٔ Nuxt داشت.
- **در برنامه:** Blazor WebAssembly و Interactive Auto، Flutter بومی و مرورگرهای دیگر. آمادگی تولید ارزیابی نشده است.

## WCP-007f — Blazor WebAssembly مستقل

- **پیاده‌سازی‌شده:** نمونهٔ مستقل در `examples/frontend/blazor-wasm/` با .NET 10، lockfile NuGet و خروجی استاتیک. فایل‌های مرورگر 0.4.0 و اتصال رویداد از اسکریپت مشترک نمونه‌های Blazor آماده می‌شوند. پیش‌نمایش روی پورت `6201` است.
- **آزموده‌شده:** `npm run test:blazor-wasm` پس از restore قفل‌شده در Chrome روی Linux گذشت. فایل runtime با MIME درست بارگیری شد و دو انتخاب صفحه‌کلید به C# رسید. دو آزمون Interactive Server، ۱۰ آزمون Node.js و بررسی توکن‌ها نیز موفق بودند.
- **محیط اجرا:** SDK 10.0.115 و بستهٔ Blazor 10.0.15. NuGet در بسته‌های مستقیم و گذرا مورد آسیب‌پذیر گزارش نکرد. انتشار بدون workload اختیاری `wasm-tools` انجام شد.
- **در برنامه:** Interactive Auto، Flutter بومی و مرورگرهای دیگر. آمادگی تولید ارزیابی نشده است.

## WCP-008a — دموی مشتری و کاتالوگ API

- **مبنای کار:** `59ee16e` در شاخهٔ `feature/platform-mvp`.
- **پیاده‌سازی‌شده:** صفحهٔ کاتالوگ در Admin Portal با اجرای HTTP وضعیت، دو قرارداد OpenAPI، نمونه‌های cURL، مسیر OIDC Discovery و پیوند به اجرای عضویت. سناریوی دمو در [راهنما](docs/integration/customer-demo.md) ثبت شد.
- **آزموده‌شده:** یک آزمون Chrome با سرویس‌های زنده برای دریافت پاسخ وضعیت و شناسهٔ درخواست، بررسی دو قرارداد OpenAPI، ورود PKCE، نقش عضو در `demo-a`، پاسخ ۴۰۳ برای `demo-b` و خروج. ۱۰ آزمون Node.js موفق بودند.
- **در برنامه:** مدیریت کاربران و نقش‌ها، ACL سطح منبع، OTP و ایمیل با صندوق تحویل محلی و قراردادهای قابل‌اجرا.

## WCP-008b — کاربران، نقش‌ها، ACL و تحویل محلی

- **مبنای کار:** commit `2734f94`. سرویس عملیات دمو روی `8183` و پنل روی `5175` اجرا می‌شوند.
- **پیاده‌سازی‌شده:** ایجاد، مشاهده، ویرایش و حذف پروفایل و نقش، فعال‌سازی یا غیرفعال‌سازی پروفایل، ACL خواندن منابع، صدور و تأیید OTP و ایمیل با صندوق تحویل محلی. SQLite وضعیت و تحویل را پایدار می‌کند. عملیات مدیریت با JWT کاربر مدیر انجام می‌شود. قرارداد OpenAPI و فرم‌های فارسی به پنل و کاتالوگ اضافه شدند.
- **آزموده‌شده:** ۱۱ آزمون Node.js، آزمون مرورگر گردش‌کار عملیات و آزمون مرورگر کاتالوگ و ورود و خروج. Chrome بارگیری Yekan دارای OFL و RTL را تأیید کرد. CSS در صورت نصب، B Yekan را در اولویت دارد.
- **محدوده:** ایجاد حساب ورود Keycloak، SMTP یا SMS بیرونی و آماده‌سازی تولید خارج از برش محلی‌اند. فایل دقیق B Yekan در محیط یافت نشد.

## WCP-008c — دموی Angular با OTP و ACL

- پروژهٔ AOT مستقل در `examples/frontend/frameworks/angular-demo/` با ماژول‌های InputOtp و Table از بستهٔ Web Components ساخته شد. پنل محلی روی `5175` خروجی را سرو می‌کند.
- Keycloak نشست مدیر را فراهم می‌کند. Angular کد را با شناسهٔ challenge از صندوق محلی پیدا می‌کند و باز شدن داشبورد به پاسخ موفق سرور بستگی دارد. داشبورد کاربران را می‌خواند و مجوز خواندن منابع را ثبت و حذف می‌کند.
- Chrome مسیر ورود واقعی، مقدار ورودی قبل از پاسخ تأیید، جدول کاربران و تغییر ACL را آزمود. تکمیل خودکار در این نمونه مربوط به صندوق دمو است و نقش عامل مستقل امنیتی را ندارد.

- **بازطراحی دموی Angular:** رابط فارسی ورود و داشبورد با نوار ناوبری، خلاصهٔ کاربران و مجوزها و چیدمان واکنش‌گرا بازطراحی شد. Chrome عرض ۳۷۵ و ۱۳۶۶ پیکسل و گردش‌کار OTP و ACL را آزمود.

- **بهبود ارائه:** نام کاربری Keycloak پیش‌پر می‌شود و OTP دمو پس از بازگشت خودکار آغاز می‌شود. Sidebar و Menu راست‌چین، Button و Table از Storybook استفاده می‌شوند. Chrome جریان خودکار و موقعیت Sidebar را آزمود. PostgreSQL روی ۵۴۳۲۹ با سه جدول migration بررسی شد.

- **مرجع تعاملی API:** قراردادهای OpenAPI عملیات، وضعیت و عضویت در کاتالوگ فارسی به ورودی‌ها، نمونهٔ درخواست، فیلدهای پاسخ و خطاها تبدیل می‌شوند. راهنمای OIDC مجزا است. Chrome مسیر Status زنده، جست‌وجوی OTP و عرض ۳۷۵ و ۱۳۶۶ پیکسل را بررسی کرد.
