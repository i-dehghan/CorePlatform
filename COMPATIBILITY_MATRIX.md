# Compatibility matrix

| Consumer or environment | Status / verification |
|---|---|
| Node.js 24 + NestJS HTTP | Actual build and HTTP acceptance |
| PGlite/PostgreSQL 17.12 | Prior full PGlite 11 applicable passed; new final Event-focused PGlite 3/3; native PostgreSQL 17.12 full 14/14 before port refinement, final focused 3/3 |
| Imbria 0.16.0 | Actual OAuth client credentials + OIDC Code/PKCE user tokens for all eight services; same tenant SSO, wrong audience, independent tenants, revocation |
| Imbria 0.20.0 candidate | Actual local eight-service OAuth + ticket event native worker acceptance passed using exact 0.20 source tree; real Chromium portal and Billing status passed; pinned candidate hosted CI added; fulfillment requires newer matching receiver |
| Imbria 0.21.0 fulfillment contract | Actual native PostgreSQL 17.12 cross-repository acceptance (three independent databases, real protected OAuth/worker, live ACL and receipt replay); pinned `6edcdb4d36ba8c5266902388495589810834f972`, exact hosted job pending; no production provider |
| Imbria 0.22.0 candidate | Exact `c11e3a5948d7104a7595eabfccc05e8f9c7c33fe` native Event Bus acceptance passed (independent API/worker, two physical databases, OAuth/HMAC synthetic receiver); nine-resource actual browser PGlite and final native store tests passed; existing Ticketing/Billing bridges passed; all nine OAuth/silent-SSO/tenant/audience/live-revocation assertions passed; pinned hosted CI pending |
| Imbria 0.23.0 candidate | Exact `df5bfda516a4f7d4399d712b296b0434530be73f` pinned for native configuration, ten-service OAuth/browser and prior bridges; actual native Configuration API + separate physical stores + OAuth user/machine + typed SDK and live ACL/rebinding rejection passed; prior pins retained; generic ten-service/browser checks pending |
| Imbria 0.24.0 stable | Exact `e47e2ff8485b832435cb0a303936fd9c40d752dc` tree `5e81d5e616a28371ce404cd471bcd9e52ddee4ce` rebuilt API; actual native Configuration→Event Bus producer, independent APIs/worker, live machine-scope revocation, isolated consumer/product refresh and lease recovery passed. Previous exact 0.22 real bridge also passed. No external send or production rollout. |
| Framework-independent fetch SDK | Actual build/HTTP acceptance; server-side, optional. 0.5 typed ConfigurationClient, internal private SDK JS/declaration package and dry-run archive; no registry publish; ten capability typed server/BFF modules, ten-service native SDK/config HTTP focused 13/13, React consumer Chromium fixture and standalone tarball recipient install/import |
| .NET, PHP/Laravel, Python, Java, Go, Ruby | Standard HTTPS/JSON/OAuth interface; actual CorePlatform clients not individually verified yet; Imbria's own existing integrations do not prove these services' client compatibility |
| React 19/Vite, Chromium | Actual responsive portal browser flows for all nine backend capabilities and tenant switch on exact Imbria 0.22, including separate native per-service stores; focused configuration-change status on exact 0.22 real operator/BFF session, native PG and 1440/390 viewport passed |
| Lit Web Components / Storybook | Actual build and RTL/LTR story render, native focus/disabled via Chromium; Angular/Vue wrappers not separately verified |
| Docker | 0.1 health boot passed 4/4 CI after fix; 0.2 extended BFF/static build pending hosted confirmation |

OAuth audience and scopes are independent of frontend framework. No provider-specific SDK required. See service docs and API inventory.

Vault nonproduction increment (exact rebuilt source): PGlite 2/2 and native PostgreSQL 17.12 7/7 including Configuration regressions; real independent Vault + Imbria 0.24.0 `e47e2ff8485b832435cb0a303936fd9c40d752dc` two native databases, OAuth machine/user scope, key-ring restart/rotation, tamper denial and revocation passed; server-only SDK and strict React consumer compile passed. Vault has no browser capability export; hosted pinned 0.23 native fixture and generated-key container boot await CI.


Protected Vault metadata and synthetic product pilot: exact current Imbria `fdcd0224b56b64bd13d8b6f57ad7e69699343b9e` tree `c4f086a230fd7f01d788313deff87994b9bcd60a`; actual four independent native PostgreSQL 17.12 DBs, Configuration/EventBus/Vault APIs and worker, scoped OAuth and persisted Vault across restart passed. Focused native 16/16 and metadata 2/2 passed. Actual Chromium 143 native operator metadata UI at 1440/390/320, light/dark, permission revocation and tenant isolation passed; full secret SDK still Node-only. Real product deployment and external KMS remain unverified. Hosted exact final candidate pending.
