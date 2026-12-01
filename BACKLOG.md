# Backlog

| ID | Priority | Scope and acceptance | Depends on | Estimate |
| --- | --- | --- | --- | --- |
| WCP-001 | P0 | مؤلفهٔ وضعیت با RTL و حالت تاریک، build استاتیک Storybook و مسیر HTTP با تست قرارداد و مرورگر | — | 6–12 h |
| WCP-002 | P0 | هویت استاندارد و دسترسی آزمایشی مبتنی بر عضویت Tenant با تست جداسازی | WCP-001 | 24–48 h |
| WCP-003 | P1 | کاربران، RBAC، Tenant و پروژه | WCP-002 | برآورد پس از تعیین قراردادها |
| WCP-004 | P1 | SMS، OTP، تنظیمات و Audit | WCP-003 | برآورد پس از تعیین قراردادها |
| WCP-005 | P1 | Admin Portal و SDK با ماتریس سازگاری | WCP-002 | برآورد پس از تعیین قراردادها |

پذیرش WCP-001: سرویس مستقل، قرارداد، صفحهٔ وضعیت، Storybook استاتیک و مسیر HTTP تا مرورگر اجرا و آزموده شدند.

WCP-002: ورود و خروج OIDC، قرارداد `GET /v1/tenants/{tenantId}/membership` و آزمون جداسازی عضویت پیاده‌سازی و با Keycloak واقعی آزموده شدند. مدیریت پایدار عضویت و نقش‌ها در WCP-003 پیگیری می‌شود.

- **WCP-003a:** migration و خواندن عضویت از PostgreSQL. WCP-003b شامل مدیریت کاربران، Tenant، پروژه، عضویت و RBAC است.
- **WCP-006a:** Badge، Card و Alert با Docs، کنترل‌ها، RTL، تم تاریک و آزمون مرورگر. ادامهٔ کاتالوگ شامل مؤلفه‌های اولیهٔ فرم و ناوبری، گروه‌های باقیماندهٔ MASTER_INSTRUCTIONS.md و مثال‌های frameworkها است.
- **WCP-006b:** منبع JSON توکن‌ها و تولید CSS، SCSS، JS و TS آزموده شد. تکمیل کاتالوگ و بررسی frameworkها باز است.

- **WCP-005a:** SDK وضعیت و عضویت Tenant و مصرف SDK در Admin Portal آزموده شدند. برای سایر سرویس‌ها، SDK هم‌زمان با API آن‌ها گسترش می‌یابد.
- **WCP-006c:** Button، Text Field و Accordion با ۱۱ Story اضافه شدند. سایر کنترل‌های فرم، ناوبری، overlay و مؤلفه‌های کسب‌وکار طبق MASTER_INSTRUCTIONS.md باقی مانده‌اند.
- **WCP-006d:** Select، Checkbox و Dialog با ۹ Story اضافه شدند. گسترش کنترل‌های فرم، ناوبری و مؤلفه‌های کسب‌وکار ادامه دارد.
- **WCP-006e:** بستهٔ مستقل مرورگر و Breadcrumb، Divider و ProgressBar تحویل شدند. پوشش ۹۳ مورد مرجع و وضعیت هر گروه در [ماتریس کاتالوگ](docs/integration/component-coverage.md) آمده است.
- **WCP-007:** Flutter Web در Chrome روی Linux ساخته و آزموده شد. WebView بومی و بررسی مستقل frameworkهای وب باقی‌اند.
- **WCP-006f:** هشت معادل اولیهٔ فرم و Fieldset تحویل شدند. پوشش مرجع به ۲۰ از ۹۳ رسید. موارد باقیمانده در [ماتریس کاتالوگ](docs/integration/component-coverage.md) نگهداری می‌شوند.
- **WCP-006g:** ۱۳ اولویت مدیریت و شش مؤلفهٔ بعدی تحویل شدند. پوشش اولیهٔ مرجع ۳۸ از ۹۳ است. ۵۵ مورد باقی‌مانده در WCP-006h تکمیل شدند.

- **WCP-006h:** هر ۵۵ مورد باقی‌مانده معادل اولیه و Story دارند. گسترش قابلیت‌ها و آزمون cross-browser در [ماتریس پوشش](docs/integration/component-coverage.md) پیگیری می‌شود.
- **WCP-007a:** ادغام AutoComplete در چهار build وب آزموده شد. AOT، SSR، مرورگرهای دیگر و Flutter بومی باز هستند.
- **WCP-007b:** Angular AOT و React SSR آزموده شدند. Next.js، Nuxt، Astro، Blazor و Flutter بومی برای آزمون مقصد باز هستند.
- **WCP-007c:** نمونهٔ Next.js App Router و Astro استاتیک اضافه شدند. بررسی Nuxt، Blazor، Flutter بومی و مرورگرهای دیگر باز است.
- **WCP-007d:** Blazor Interactive Server و رندر اولیه در Chrome آزموده شدند. Nuxt، Blazor WebAssembly و Interactive Auto، Flutter بومی و بررسی مرورگرهای دیگر باز هستند.
- **WCP-007e:** Nuxt SSR با خروجی Nitro و آزمون Chrome تحویل شد. Blazor WebAssembly و Interactive Auto، Flutter بومی و مرورگرهای دیگر باز هستند.
- **WCP-007f:** Blazor WebAssembly مستقل با انتشار استاتیک و آزمون Chrome تحویل شد. Interactive Auto، Flutter بومی و مرورگرهای دیگر باز هستند.
- **WCP-008a:** مسیر دمو و کاتالوگ API برای Status، ورود و نقش عضویت تحویل شدند. WCP-008b، دموی کاربران و ACL پس از WCP-003b و دموی OTP و ایمیل پس از پیاده‌سازی سرویس‌های متناظر.
- **WCP-008b:** گردش‌کار محلی کاربران، نقش‌ها، ACL، OTP و ایمیل آزموده شد. مدیریت هویت در Keycloak، تأمین‌کننده بیرونی و دامنهٔ تولید در WCP-003 و WCP-004 پیگیری می‌شوند.
- **WCP-008c:** دموی Angular با دریافت و تأیید OTP محلی، نمایش کاربران و تغییر ACL تحویل و در مرورگر آزموده شد.
