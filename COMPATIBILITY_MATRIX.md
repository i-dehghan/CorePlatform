# Compatibility Matrix

| Surface | Environment | Evidence |
| --- | --- | --- |
| Storybook build | Node.js 24.22.3، npm 11.19.1 | ساخت استاتیک موفق |
| Web Component | Google Chrome محلی | هفت آزمون Playwright موفق روی Storybook استاتیک، شامل دو مقایسهٔ تصویری با Chrome 158.0.8127.88 روی Linux |
| HTTP client | Node.js 24.22.3 | پاسخ‌های تزریق‌شده و HTTP واقعی |
| HTTP endpoint | Node.js 24.22.3 | آزمون 200، 503، 404 و 405 روی loopback |
| Admin Portal | Google Chrome روی Linux | مسیر سرتاسری از مرورگر تا HTTP واقعی |
| مصرف‌کننده‌های framework و مرورگرهای دیگر | در برنامه | آزمون سازگاری اجرا نشده است |
| Tenant Access | Node.js 24.22.3 | درخواست HTTP واقعی و آزمون توکن امضاشده، issuer، audience، نوع توکن، انقضا و جداسازی Tenant |
| ورود و خروج OIDC | Keycloak 26.8.2، Chrome روی Linux | ورود با PKCE، عضویت ۲۰۰، رد Tenant دیگر با ۴۰۳ و خروج |
