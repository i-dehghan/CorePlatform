# Compatibility matrix

| Consumer or environment | Status / verification |
|---|---|
| Node.js 24 + NestJS HTTP | Actual build and HTTP acceptance |
| PGlite/PostgreSQL 17.12 | Actual local isolated DB domain acceptance (PGlite 11 applicable, PostgreSQL 12/12) |
| Imbria 0.16.0 | Actual OAuth client credentials + OIDC Code/PKCE user tokens for all eight services; same tenant SSO, wrong audience, independent tenants, revocation |
| Imbria 0.20.0 candidate | Actual local eight-service OAuth + ticket event native worker acceptance passed using exact 0.20 source tree; real Chromium portal and Billing status passed; pinned candidate hosted CI added; fulfillment requires newer matching receiver |
| Imbria 0.21.0 fulfillment contract | Actual native PostgreSQL 17.12 cross-repository acceptance (three independent databases, real protected OAuth/worker, live ACL and receipt replay); pinned `6edcdb4d36ba8c5266902388495589810834f972`, exact hosted job pending; no production provider |
| Framework-independent fetch SDK | Actual build/HTTP acceptance; server-side, optional |
| .NET, PHP/Laravel, Python, Java, Go, Ruby | Standard HTTPS/JSON/OAuth interface; actual CorePlatform clients not individually verified yet; Imbria's own existing integrations do not prove these services' client compatibility |
| React 19/Vite, Chromium | Actual responsive portal browser flows for all eight backend capabilities and tenant switch |
| Lit Web Components / Storybook | Actual build and RTL/LTR story render, native focus/disabled via Chromium; Angular/Vue wrappers not separately verified |
| Docker | 0.1 health boot passed 4/4 CI after fix; 0.2 extended BFF/static build pending hosted confirmation |

OAuth audience and scopes are independent of frontend framework. No provider-specific SDK required. See service docs and API inventory.
