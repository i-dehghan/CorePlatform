# Project Status — WebNegah Core Platform

## Current verified state
- Repository: `i-dehghan/CorePlatform`
- Baseline branch: `main`
- Existing project specification: `MASTER_INSTRUCTIONS.md`
- Implementation status: **not yet verified as implemented**. At setup, the root contained the specification and a short README. No working backend, Storybook or MVP was verified.
- Architectural intent: independently deployable microservices, framework-agnostic REST/OpenAPI clients, Web Components and Storybook.

## Next Codex task
1. Inspect repository tree and latest HEAD.
2. Confirm current implementation and identify gaps against `MASTER_INSTRUCTIONS.md`.
3. Create a short product/architecture plan, ADRs, prioritized backlog, and compatibility plan.
4. Implement and test the first minimal end-to-end vertical slice with runnable instructions.
5. Update this status file with branch/commit, delivered functionality, test results, blockers and next action.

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
- **در برنامه:** WCP-002، انتخاب راهکار استاندارد هویت و آزمون جداسازی Tenant. بررسی سازگاری frameworkها باقی مانده است.
- **آمادگی تولید:** ارزیابی نشده است.
