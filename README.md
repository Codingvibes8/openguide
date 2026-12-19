# OpenGuide

Open-source, self-hostable in-app onboarding and product tours — an AGPLv3 alternative to WalkMe and Userpilot.

OpenGuide gives product teams a **dashboard**, a **visual selector builder**, **BYOK AI tour generation**, and a **~12 KB Shadow DOM widget** that renders guided tours, checklists, tooltips, and announcement banners on any website.

```html
<script src="https://your-openguide.example/og.js" data-key="pk_your_public_key" data-user-id="USER_ID" data-traits='{"plan":"pro"}' defer></script>
```

---

## Features

- **Four flow types from one widget** — spotlight/popover `tour`, docked `checklist`, anchored `tooltip`, and pinned top `banner`. Steps advance on a button click (`next_btn`) or by clicking the highlighted target (`click`).
- **Visual Selector Builder** — load a same-origin preview in an iframe, point-and-click any element, and get a resilient selector that prefers stable test attributes, IDs, and semantic anchors over brittle DOM paths. Edit title/body (Markdown), placement, advance trigger, reorder steps, and publish — with live target highlighting.
- **AI Generate from Snapshot** — capture the preview DOM (or paste HTML), pick a workspace BYOK provider (OpenAI, Anthropic, or Google), and receive Zod-validated, selector-safe steps. Snapshots are sanitized before any model sees them; keys never reach the browser.
- **Funnel analytics** — per-flow impressions, step completion, drop-off, daily series, and final-step conversion with KPI cards, a Recharts funnel, and a step drop-off table.
- **Multi-tenant workspaces & projects** — projects carry a public key, URL-matching flows, allowed origins for CORS, and a theme.
- **Self-hosted by default** — single-admin Auth.js login out of the box, optional Clerk, optional Stripe Checkout behind flags.
- **Privacy-first event ingestion** — raw visitor IDs never touch SQL; they are HMAC-hashed with `USER_HASH_SALT` before storage.

---

## Architecture

```text
apps/
  web/               Next.js 16 App Router: dashboard UI, visual builder, /demo target app, REST APIs
  widget/            Vite + Preact embeddable script (Shadow DOM, ~12 KB gzipped, 15 KB budget gate)
packages/
  db/                PostgreSQL schema + Drizzle ORM, migrations, AES-256-GCM crypto, URL/trait matching, funnel analytics, seed
  ai-builder/        HTML sanitizer, resilient selector engine, selector safety rules, AI SDK 7 BYOK tour generator
.claude/             ECC agent baseline (ecc-universal@2.2.3) + OpenGuide task agents (openguide-*.md)
docker-compose.yml   Postgres 16 + web image
Dockerfile           Multi-stage production image
```

### The five tables

| Table | Purpose |
| --- | --- |
| `workspaces` | Tenant boundary, plan, theme, encrypted BYOK keys, default AI provider |
| `projects` | Public widget key, allowed origins, theme overrides |
| `flows` | Tour/checklist/tooltip/banner definitions: URL pattern, targeting rules, draft/published status |
| `flow_steps` | Ordered steps: `cssSelector`, `title`, `bodyMarkdown`, `placement`, `triggerNext` |
| `flow_events` | Append-only funnel events: `impression`, `step_completed`, `dismissed`, `completed` with hashed end-user ID |

Only these five tables back the public runtime payloads. All foreign keys cascade from `workspaces`.

---

## Quick start (local dev)

Requirements: Node.js ≥ 22 (developed on 24.18), pnpm 10, and a PostgreSQL database (local or `docker compose up postgres`).

```bash
pnpm install
cp .env.example .env     # edit secrets if you like
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Open <http://localhost:3000>.

- `/login` — sign in with the seeded admin (`ADMIN_EMAIL` / `ADMIN_PASSWORD` from `.env`).
  - With the committed `.env.example` values: `admin@openguide.local` / `change-me-now`.
  - With no `.env` (or the Docker Compose defaults): `admin@openguide.local` / `openguide-demo`.
- `/overview` — KPIs, embed snippet, launch checklist.
- `/flows` — create/filter/publish/delete flows, open the builder or analytics.
- `/builder/[flowId]` — visual selector builder + AI Generate.
- `/analytics` — funnel, drop-off, daily trend.
- `/settings` — allowed origins, workspace/project names, theme, BYOK AI keys, billing (flagged).
- `/demo` — public fictional "Northwind Analytics" product page with the real widget embedded via `pk_demo_openguide`. Try `/demo?tooltip=1` and `/demo?banner=1`.

Useful commands:

```bash
pnpm verify             # check:any + typecheck + test + build (includes widget 15 KB gate)
pnpm typecheck
pnpm test
pnpm build
pnpm check:any          # fails on explicit `any` in source
pnpm db:generate        # drizzle-kit generate after schema edits
pnpm db:migrate
pnpm db:seed
pnpm widget:build       # builds apps/widget/dist/og.js and fails if gzip > 15 KB
pnpm widget:size        # benchmark only (raw, gzip, budget, headroom)
```

### Docker Compose (one command)

```bash
docker compose up --build
```

This starts Postgres 16 (with a healthcheck and named volume) plus the OpenGuide web image; the container runs migrations, seeds only when the database is empty, and starts Next.js on port 3000. Override `ADMIN_PASSWORD`, `AUTH_SECRET`, `API_KEY_ENCRYPTION_KEY`, `USER_HASH_SALT`, etc. via your shell or `.env`.

> **Verification note:** Docker and PostgreSQL were not available on the machine that built this repository, so `docker compose up --build` and the `Dockerfile` were reviewed statically and not executed end-to-end. The same migrations and seed code are exercised against PGlite (WASM Postgres) in integration tests, and the production Next.js server was smoke-tested locally with `next start`.

---

## Environment variables

| Variable | Default | Notes |
| --- | --- | --- |
| `DATABASE_URL` | `postgresql://openguide:openguide@localhost:5432/openguide` | Matches `docker-compose.yml` |
| `NEXT_PUBLIC_APP_URL` | `http://localhost:3000` | Used in embed snippets |
| `AUTH_PROVIDER` | `authjs` | `authjs` (self-hosted single admin) or `clerk` |
| `AUTH_SECRET` | dev fallback / random in prod | Set to a long random string in production (falls back to a random per-process secret if omitted) |
| `NEXTAUTH_URL` | `http://localhost:3000` | Auth.js base URL |
| `ADMIN_EMAIL` | `admin@openguide.local` | Auth.js admin login (`lib/env.ts`) |
| `ADMIN_PASSWORD` | `openguide-demo` (code) / `change-me-now` (`.env.example`) | **Change in production**; compare is constant-time |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | — | Required when `AUTH_PROVIDER=clerk` |
| `API_KEY_ENCRYPTION_KEY` | — | ≥ 16 chars; required before saving BYOK keys (AES-256-GCM). Missing → `503 ENCRYPTION_UNAVAILABLE` |
| `USER_HASH_SALT` | — | HMAC pepper for hashing end-user IDs |
| `FEATURE_BILLING` | `false` | Enables Stripe Checkout upgrade buttons |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_PRO`, `STRIPE_PRICE_ENTERPRISE` | — | Required for billing checkout/webhook |
| `AI_DEFAULT_PROVIDER` | `openai` | Fallback provider when the workspace has no default |
| `OPENAI_MODEL` | `gpt-4.1-mini` | Optional override |
| `ANTHROPIC_MODEL` | `claude-sonnet-4-5` | Optional override |
| `GOOGLE_MODEL` | `gemini-2.5-flash` | Optional override |
| `EVENT_RATE_LIMIT_PER_MINUTE` | `240` | Per-key/IP rate limit for `POST /api/v1/events` |

---

## Authentication & billing flags

- **Auth.js (default):** credentials provider with a single configured admin. JWT sessions, `trustHost`, login at `/login`. `apps/web/proxy.ts` performs an optimistic session-cookie redirect for protected pages and delegates real checks to the server (`getSessionUser()` in the dashboard layout and every API route).
- **Clerk (`AUTH_PROVIDER=clerk`):** `clerkMiddleware` + `auth.protect()` via `apps/web/proxy.ts`, `<ClerkProvider>` in the root layout, `<SignIn />` on `/login`, and Clerk sign-out in the user menu.
- **Billing (`FEATURE_BILLING=true`):** Settings shows Pro/Enterprise upgrade buttons that call `POST /api/billing/checkout`, which creates a Stripe Checkout Session and returns its URL. `POST /api/billing/webhook` verifies the Stripe signature and updates the workspace plan. With the flag off, checkout returns `404 BILLING_DISABLED`; missing Stripe env returns `503 BILLING_NOT_CONFIGURED`.

---

## Widget runtime

Embed once, as a classic script (so `document.currentScript` resolves its `data-*` attributes):

```html
<script src="https://your-openguide.example/og.js"
        data-key="pk_..."
        data-user-id="USER_ID"
        data-traits='{"plan":"pro"}'
        defer></script>
```

| Attribute | Required | Purpose |
| --- | --- | --- |
| `data-key` | yes | Project public key (`pk_...`) |
| `data-api` | no | OpenGuide origin if different from the script origin |
| `data-user-id` | no | Stable visitor ID; otherwise a persistent anonymous `og_uid_<key>` is generated in `localStorage` |
| `data-traits` | no | JSON object of primitive traits used by targeting rules (e.g. `plan`, `role`) |

**Behavior:**

1. Reads config, then `GET {api}/api/v1/widget-config?key=&url=<location.href>&traits=<JSON>` (credentials omitted) and filters published flows by URL pattern and targeting rules.
2. Renders inside a **Shadow DOM** host (`[data-openguide="root"]`) styled in its own `<style>`, so host page CSS never leaks in.
3. **Focus precedence:** at most one focus flow (a `tour` is preferred over a `tooltip`). When no focus flow remains, a matching `banner` renders first, then a matching `checklist`. A step with `triggerNext: "click"` advances when the visitor clicks the highlighted target (capture-phase handler calls `preventDefault()`).
4. Completion state persists per flow in `localStorage` (`og_done_<flowId>`, checklist progress `og_check_<flowId>`), so returning visitors are not re-onboarded.
5. **Events** (`impression`, `step_completed`, `dismissed`, `completed`) are queued and batched, then sent as `text/plain` JSON (`{ key, endUserId, events }`) via `navigator.sendBeacon` with a `fetch(..., { keepalive: true })` fallback. Trailing `text/plain` avoids CORS preflight.
6. **Size budget:** `pnpm --filter @openguide/widget build` fails if `og.js` exceeds **15 KB gzipped**.

### Bundle benchmark

Measured from the production build (`pnpm widget:size`):

| Metric | Value |
| --- | --- |
| Raw (`og.js`, IIFE) | 34,550 B (33.74 KB) |
| **Gzip (level 9)** | **12,410 B (12.12 KB)** |
| Budget | 15,360 B (15 KB) |
| Headroom | 2,950 B (2.88 KB) |

**Positioning note:** `@floating-ui/dom` was evaluated and removed during implementation because it pushed the widget over the 15 KB gzip gate. Positioning is handled by a compact custom module (`apps/widget/src/dom.ts`) implementing `computeFloatingPosition`, `useRect`, and `useFloating` (flip/shift-style placement for tours, tooltips, and banners). Dependencies: `preact` only (dev: Vite, TypeScript, Vitest, happy-dom).

---

## AI Generate from Snapshot (BYOK)

Pipeline (`packages/ai-builder` + `POST /api/flows/[id]/generate-ai`):

1. **Sanitize** (`sanitizeSnapshot`): removes `<script>`, `<style>`, hidden/invisible and non-content elements, strips `on*` handlers, `javascript:`/`data:` URLs and unsafe attributes, removes/redacts PII patterns (emails, phone-like strings, card-like numbers), truncates oversized documents, and reports stats (`inputBytes`, `outputBytes`, `elements`, `removedElements`, `redactions`, `truncated`).
2. **Load provider credentials** for the workspace (per-request provider override, else workspace default, else `AI_DEFAULT_PROVIDER`). Keys are stored AES-256-GCM encrypted in `workspaces` and are write-only in the API and UI.
3. **Generate structured output** via the Vercel AI SDK (`ai@7`, `@ai-sdk/openai`, `@ai-sdk/anthropic`, `@ai-sdk/google`). AI SDK 7 removed the `generateObject` helper from the `ai` package, so `packages/ai-builder/src/ai.ts` wraps `generateText({ output: Output.object({ schema }) })` directly.
4. **Validate & harden** with Zod: each step needs a `title`, `bodyMarkdown`, `placement`, `triggerNext`, and a `cssSelector` that passes `isSafeSelector` (rejects `on*` attributes, `javascript:`/`vbscript:`/`data:` values, bare `body`/`html`/`*`/`:root`, and forbidden tags like `script`, `iframe`, `svg`). Non-compliant steps are dropped and replaced with safe heuristic fallbacks derived from interactive elements in the snapshot when possible.
5. With `apply: true` the validated steps replace the flow's steps atomically; the UI refreshes the editor with them.

Simply put: **sanitized snapshot → model → Zod-validated safe steps**.

---

## REST API summary

Authenticated dashboard endpoints (session required; JSON error envelope `{ error: { code, message, details? } }`):

| Method & path | Purpose |
| --- | --- |
| `GET /api/workspaces` | List workspaces (bootstraps a starter workspace/project when the DB is empty) |
| `POST /api/workspaces`, `GET/PATCH /api/workspaces/[id]` | Create/read/update workspace |
| `GET/PUT /api/workspaces/[id]/keys` | Masked BYOK key status / save, clear, or set default provider |
| `GET/POST /api/projects`, `GET/PATCH/DELETE /api/projects/[id]` | Projects: name, `allowedOrigins`, `theme`, public key |
| `GET/POST /api/flows`, `GET/PATCH/DELETE /api/flows/[id]` | Flows: type, `urlPattern`, targeting rules, status |
| `GET/PUT/POST /api/flows/[id]/steps` | List steps / atomically replace and reorder steps / append one step |
| `PATCH/DELETE /api/flows/[id]/steps/[stepId]` | Update or delete a single step |
| `POST /api/flows/[id]/generate-ai` | Sanitize + generate + optionally apply AI steps |
| `GET /api/flows/[id]/analytics?days=7\|30\|90` | Funnel, drop-off, daily series, `finalStepConversion` |
| `POST /api/billing/checkout` | Create Stripe Checkout session (flag-gated) |
| `POST /api/billing/webhook` | Stripe webhook (signature verified) |

Public runtime endpoints:

| Method & path | Purpose |
| --- | --- |
| `GET /api/v1/widget-config?key=&url=&traits=` | Config for matching published flows; CORS per project `allowedOrigins` |
| `POST /api/v1/events` | Rate-limited, Zod-validated event batch ingestion; hashes `endUserId`; CORS per `allowedOrigins` |
| `OPTIONS` on both | Preflight restricted to allowlisted origins |

---

## Testing & verification

```bash
pnpm verify
```

Current suite: **153 tests across 14 files**.

| Package | Tests | Coverage highlights |
| --- | --- | --- |
| `@openguide/db` | 47 | URL glob/exact/regex matching, trait targeting, event hashing, AES-256-GCM crypto, funnel aggregation, PGlite migration + query integration |
| `@openguide/ai-builder` | 47 | Sanitization (scripts/styles/hidden/PII/attributes), selector generation + uniqueness + safety, AI structured output + fallback |
| `@openguide/widget` | 16 | Env/config parsing, traits, event batching/transport |
| `@openguide/web` | 43 | Validation schemas, CORS/origin checks, service-layer integration (PGlite), BYOK key handling, AI generation flow, analytics |

Also enforced: `pnpm check:any` (no explicit `any` in app/package source), strict TypeScript with `noUncheckedIndexedAccess`, and the widget gzip gate.

**Not verified in this environment:** live Docker Compose build/run, a real PostgreSQL server, and live calls to OpenAI/Anthropic/Google (no keys). Those paths are covered by PGlite integration tests, injectable generators/stubs, and a production `next start` smoke test of `/login`, `/overview` redirect, `/demo`, `/og.js`, and `/builder/*` protection.

---

## How OpenGuide compares

| | **OpenGuide** | WalkMe | Userpilot |
| --- | --- | --- | --- |
| License / hosting | AGPLv3, self-hostable | Proprietary SaaS | Proprietary SaaS |
| Data residency | Your Postgres | Vendor cloud | Vendor cloud |
| Widget size | ~12 KB gzipped, Shadow DOM | Heavier multi-script runtime | Heavier runtime |
| AI tour authoring | Built-in, **your own keys** (OpenAI/Anthropic/Google) | Vendor AI features | Vendor AI features |
| Pricing | Free (self-host) | Enterprise sales | Tiered subscription |
| Visual builder | Included | Included | Included |
| Analytics | First-party funnel + drop-off in your DB | Advanced DAP suite | Product analytics add-ons |
| Extensibility | Full source, TypeScript monorepo | Closed | Closed |

OpenGuide focuses on the core onboarding loop — tours, checklists, tooltips, banners, targeting, analytics, and AI drafting — without vendor lock-in or per-seat pricing.

---

## Repository agents (ECC)

The ECC baseline was installed with `ecc-universal@2.2.3` (`--target claude-project --modules agents-core,rules-core`). OpenGuide task agents live in `.claude/agents/openguide-*.md` and are documented in `AGENTS.md`: orchestrator, db, widget, ai, web, and qa.

---

## License

AGPL-3.0-or-later. See [LICENSE](./LICENSE).
