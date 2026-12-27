# Compatibility matrix

| Consumer or environment | Status / verification |
|---|---|
| Node.js 24 + NestJS HTTP | Actual build and HTTP acceptance |
| PGlite/PostgreSQL 17.12 | Actual local isolated DB domain acceptance (PGlite 10 applicable, PostgreSQL 11/11) |
| Imbria 0.16.0 | Actual OAuth client credentials + OIDC Code/PKCE user tokens for all eight services; same tenant SSO, wrong audience, independent tenants, revocation |
| Framework-independent fetch SDK | Actual build/HTTP acceptance; server-side, optional |
| .NET, PHP/Laravel, Python, Java, Go, Ruby | Standard HTTPS/JSON/OAuth interface; actual CorePlatform clients not individually verified yet; Imbria's own existing integrations do not prove these services' client compatibility |
| Angular/React/Vue/other UI | REST interface only; complete Web Components/Storybook/wrappers and browser integration pending |
| Docker | Build/startup CI configured, locally unrun until hosted CI reports outcome |

OAuth audience and scopes are independent of frontend framework. No provider-specific SDK required. See service docs and API inventory.
