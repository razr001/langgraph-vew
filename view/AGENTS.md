# langgraph-view Engineering Rules

## Project Layout

Single Next.js 16 app (App Router, Turbopack) at the repository root. No
monorepo, no workspace packages.

- `src/app/` - App Router: layouts, pages, and API routes (`src/app/api/...`).
  Route handlers are the BFF to the upstream LangGraph server.
- `src/features/` - product features by domain (`connections`, `graphs`,
  `runs`, `threads`, `interrupts`, `debugger`, `workspace`).
- `src/lib/server/` - server-only domain logic: `connections/` (store, service,
  policy, transport), `graphs/`, `runs/`, `threads/`, `checkpoints/`,
  `storage/`, `observability/`, and `container.ts` (composition root). Uses
  `node:` builtins and `fetch`; never imported by client components.
- `src/lib/debugger/` - deterministic debug state machine and reducers.
- `src/lib/langgraph-client/` - upstream DTO validation and contracts.
- `src/components/ui/` - shadcn-style primitives (`cn` in `lib/cn.ts`).
- `src/i18n/` - typed bilingual catalogs (en / zh-CN) and runtime.
- `tests/` - Playwright e2e (`e2e/`) and fixtures (`fixtures/`).

## Boundaries

- Client components (`'use client'`) never import from `src/lib/server/`.
- `node:` / `fetch` code stays under `src/lib/server/`, reached only via route
  handlers and `container.ts`.
- No hard-coded UI strings; messages live in `src/i18n/catalogs.ts`.

## Conventions

- TypeScript strict, `verbatimModuleSyntax`, `exactOptionalPropertyTypes`,
  `noUncheckedIndexedAccess`. Prettier: single quotes, `printWidth: 100`,
  `endOfLine: lf`. ESLint `--max-warnings 0`.
- Conditional spread for optional props:
  `{...(x === undefined ? {} : { prop: x })}`.

## Commands

- `pnpm dev` (port 3030 by default; `PORT` overrides), `pnpm build`,
  `pnpm start`.
- `pnpm typecheck` (`tsc --noEmit`), `pnpm test`, `pnpm test:coverage`,
  `pnpm lint`, `pnpm format` / `format:check`, `pnpm test:e2e`.
- `pnpm verify` - full gate: format:check, lint, typecheck, test:coverage, build.