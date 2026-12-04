# Codex Repository Instructions — WebNegah Core Platform

## Mandatory reading order
1. Read `MASTER_INSTRUCTIONS.md` fully; it is the authoritative product and engineering specification.
2. Read `PROJECT_STATUS.md`, `ARCHITECTURE.md`, `BACKLOG.md`, and relevant ADRs if present.
3. Inspect the current Git branch, HEAD commit, repository tree, dependency manifests, and existing tests before making changes.
4. If documents conflict, report the conflict and propose a resolution. Do not quietly reinterpret requirements.

## Mission
Build a working, reusable WebNegah Core Platform (WCP) consisting of independently deployable backend microservices, framework-neutral APIs/SDKs, an accessible Web Components design system with Storybook, and an admin portal. The current repository might contain documentation only. Never claim a working MVP is implemented until actual code and tests establish it. The business proposal's “MVP ready” statement must not be used as evidence of this repository's implementation status.

## Core constraints
- Preserve framework independence of consumers: backend integrations through documented HTTP/OpenAPI and optional SDKs; frontend through standard Web Components with optional framework adapters.
- Microservices are the target architecture; define cohesive service boundaries and avoid generating many empty services.
- Prioritize first working vertical slice, then implement identity, users, RBAC, tenants/projects, SMS, OTP, configuration, audit, admin UI, tokens, components, and Storybook incrementally.
- Follow API-first, contract-first, security-by-design, tenant isolation, and independently owned service data.
- Preserve `Tenant`, `Tenancy`, and `Multi-Tenancy` terminology untranslated.
- Do not use real secrets, production customer information, or insecure mock authentication in deliverable code.

## Workflow
- Work on a dedicated feature branch; do not push directly to `main`.
- First perform repository discovery and create architecture/ADR, scoped implementation plan, and backlog.
- Then deliver a runnable end-to-end slice. Avoid massive speculative scaffolding.
- For each slice: implementation + tests + commands + docs + acceptance evidence.
- Run relevant tests and record exact outcomes; never invent passing tests or compatibility.
- Update `PROJECT_STATUS.md`, `BACKLOG.md`, `CHANGELOG.md`, and compatibility notes with verified facts and next steps.
- Create a pull request summarizing changed files, risks, how to run, actual tests, and remaining work.
- Require explicit approval before destructive changes, force pushes, breaking API/database changes, secret handling changes, or major architectural shifts.
- Do not merge PRs without user approval.

## Communication
- Summaries, questions and reports in Persian.
- Code, identifiers, filenames, commit messages and API contracts in English.
- Clearly separate planned, implemented, tested, and production-ready capabilities.
