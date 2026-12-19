# OpenGuide agent guide

This repo uses the agent operating system installed with:

```bash
npx --yes ecc-universal@2.2.3 install --target claude-project --modules agents-core,rules-core
```

The ECC baseline lives in `.claude/rules/ecc`, `.claude/AGENTS.md`, and `.claude/agents`.
Task-specific OpenGuide agents are added alongside it in `.claude/agents/openguide-*.md`:

| Agent | Owns | Use for |
| --- | --- | --- |
| `openguide-orchestrator` | Delivery plan | Stage sequencing, integration, push gates |
| `openguide-db` | `packages/db` | Schema, migrations, crypto, matching, analytics, seed |
| `openguide-widget` | `apps/widget` | Preact runtime, Shadow DOM, Floating UI, event batching, size budget |
| `openguide-ai` | `packages/ai-builder` | Sanitizer, selector heuristics, AI SDK provider calls, fallbacks |
| `openguide-web` | `apps/web` | APIs, auth, billing, dashboard, visual builder |
| `openguide-qa` | Release gate | Tests, typecheck, 15 KB check, security review |

## Working agreements

- TypeScript strict mode everywhere; no explicit `any` in source (`pnpm check:any`).
- All untrusted input is parsed with Zod. All HTML snapshots go through `sanitizeSnapshot` before reaching a model.
- BYOK keys are encrypted at rest, write-only in APIs/UI, and never logged.
- Raw end-user identifiers never touch SQL; hash with `hashEndUserId` first.
- Public runtime payloads use only the five tables in `packages/db`; do not add hidden state tables without a design note.
- Every stage must pass `pnpm typecheck`, the relevant tests, and the relevant build before pushing.

## Useful commands

```bash
pnpm install
pnpm dev
pnpm verify
pnpm --filter @openguide/web build
pnpm --filter @openguide/widget build   # fails if og.js exceeds 15 KB gzipped
pnpm --filter @openguide/db db:generate
pnpm --filter @openguide/db db:migrate
pnpm --filter @openguide/db db:seed
```
