# OpenGuide

Open-source, self-hostable in-app onboarding and product tours — an AGPLv3 alternative to WalkMe and Userpilot.

> Full documentation, architecture notes, bundle-size benchmarks, and screenshots are completed alongside the implementation stages.

## Monorepo layout

```text
apps/
  web/               Next.js App Router dashboard, APIs, and /demo target app
  widget/            Vite + Preact embeddable script (Shadow DOM + Floating UI)
packages/
  db/                PostgreSQL schema, Drizzle ORM, migrations, crypto, analytics, seed
  ai-builder/        DOM sanitizer, resilient selectors, Zod-validated AI tour generator
.claude/             ECC agent baseline + OpenGuide task agents
```

## Quick start

```bash
pnpm install
cp .env.example .env
pnpm db:migrate
pnpm db:seed
pnpm dev
```

Then open http://localhost:3000. The seeded self-hosted login defaults to `admin@openguide.local` / `change-me-now` from `.env.example`.

## Agents

ECC agents were installed with `ecc-universal@2.2.3`; OpenGuide-specific agents live in `.claude/agents/openguide-*.md` and are documented in `AGENTS.md`.

## License

AGPL-3.0-or-later. See [LICENSE](./LICENSE).
