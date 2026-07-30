# Implementation Plan: Migrate langgraph-view to Next.js

## Overview

Migrate the `view/` workspace from its current split architecture - a Vite +
React 19 SPA (`apps/web`) and a Fastify API server (`apps/server`) that proxies
upstream LangGraph traffic and serves the SPA build - into a single full-stack
Next.js application (App Router). The Next.js app renders the workspace UI and
exposes the existing `/api/*` surface as Route Handlers on the Node.js runtime,
preserving long-lived SSE streaming of LangGraph runs. The migration is
incremental: the new app coexists with the legacy apps until a final cutover,
and the framework-agnostic service layer is extracted into a shared package so
both HTTP layers share one source of truth.

All commands run from `view/`. Every task must preserve a green build and leave
`cli/` untouched.

## Architecture Decisions

- **Full-stack Next.js (App Router).** A single Next.js app replaces both
  `apps/web` and `apps/server`. `/api/*` becomes Route Handlers
  (`app/api/.../route.ts`). Most faithful to "the Next.js way"; removes the
  SPA/proxy split. (Adjustable - see Open Questions.)
- **Node.js runtime, self-hosted.** All routes use `export const runtime =
  'nodejs'`. Long-lived SSE relay of upstream LangGraph runs is incompatible
  with serverless/Edge time limits. Deployment stays a Node container on
  `:3030`.
- **Incremental coexistence.** Add `apps/web-next` alongside the legacy apps;
  keep them runnable and green until cutover. Migrate API and UI slice-by-slice.
- **Extract a shared `packages/api-core`.** Move the framework-agnostic service
  layer (connection/graph/run/interrupt/thread/checkpoint/workspace/telemetry/
  security stores and services) out of `apps/server/src` into `packages/api-core`.
  Both the legacy Fastify `app.ts` and the new Next.js Route Handlers import from
  `api-core`, eliminating duplication and drift during coexistence.
- **Reuse workspace packages.** `packages/ui`, `i18n`, `langgraph-client`,
  `debugger-core` stay as-is. Add `"use client"` to interactive `ui` components
  (Radix). Transpile workspace packages via `transpilePackages`.
- **Client-component workspace.** The workspace is a hooks/xyflow/TanStack-Query/
  localStorage app. Root layout is a server component; `app/page.tsx` renders a
  `"use client"` `<Workspace/>`. Module-scope browser globals (`localStorage`/
  `document` in `main.tsx`) move into client effects.
- **SSE via ReadableStream.** Streaming Route Handlers return
  `new Response(readableStream)` piped from the upstream, with
  `export const dynamic = 'force-dynamic'`. Client stream consumption
  (`run-stream.ts`) is unchanged.
- **Tests.** Keep vitest for packages and unit tests; port the Fastify
  `app.test.ts` API contract tests to Route Handler tests; retarget Playwright
  e2e to the Next.js dev server.

## Current Architecture (reference)

- `apps/web`: Vite 8 + React 19 SPA, TanStack Query, react-hook-form,
  react-i18next, Tailwind 4, `@xyflow/react`. Single workspace view (no client
  router). Vite proxies `/api` -> `:3030`.
- `apps/server`: Fastify 5. `buildApp()` registers `/api/*` routes, sets
  security headers, and optionally serves the built SPA. `main.ts` listens on
  `:3030` with an in-memory connection store and a file workspace store.
  `relayStream()` hijacks the reply to pipe upstream SSE.
- `packages`: `ui` (Radix/shadcn), `i18n`, `langgraph-client` (zod contract
  parsing, shared), `debugger-core` (event model, shared), `config` (tsconfig).
- Production: Dockerfile runs `node apps/server/dist/main.js`; serves API +
  `apps/web/dist`. compose exposes `:3030`.

## Task List

### Phase 1: Foundation
- [ ] T01 Scaffold the Next.js app
- [ ] T02 Port global styles, fonts, and root layout
- [ ] T03 Make ui components client-safe and verify package transpilation

### Checkpoint: Foundation
- [ ] Next.js app builds; `next dev` serves a styled blank page; workspace
      packages transpile

### Phase 2: Shared API core
- [ ] T04 Extract connection layer into packages/api-core
- [ ] T05 Extract graph + thread + checkpoint services into packages/api-core
- [ ] T06 Extract run + interrupt + workspace + telemetry + security services

### Checkpoint: API core
- [ ] Fastify server still passes all tests importing from api-core; legacy
      behavior unchanged

### Phase 3: API layer in Next.js
- [ ] T07 Migrate simple/workspace API routes to Route Handlers
- [ ] T08 Migrate connections + graphs routes to Route Handlers
- [ ] T09 Migrate threads + checkpoints routes to Route Handlers
- [ ] T10 Migrate streaming routes to Route Handlers (SSE)

### Checkpoint: API parity
- [ ] All `/api/*` served by Next.js; contract tests pass against `next dev`;
      legacy Fastify still runs

### Phase 4: UI port
- [ ] T11 Port providers and the app shell skeleton
- [ ] T12 Port connection-management features
- [ ] T13 Port graph canvas and breakpoints
- [ ] T14 Port run composer, input editor, and streaming UI
- [ ] T15 Port interrupts, HITL, and the debugger/trace panels

### Checkpoint: UI parity
- [ ] Full workspace runs in Next.js against Next.js API; ported web tests pass

### Phase 5: Tests and tooling
- [ ] T16 Retarget Playwright e2e to the Next.js dev server
- [ ] T17 Port vitest web component tests into the Next.js app

### Checkpoint: Tests green
- [ ] format/lint/typecheck/test/build all green on the Next.js app

### Phase 6: Cutover
- [ ] T18 Replace legacy apps; update turbo/scripts/Dockerfile/compose
- [ ] T19 Final verification and container smoke test

### Checkpoint: Complete
- [ ] Legacy apps removed; single Next.js app; `pnpm verify` green; Docker build
      + compose smoke pass

## Risks and Mitigations

| Risk | Impact | Mitigation |
|------|--------|------------|
| SSE streaming buffered/limited in Next.js | High | Node runtime + `force-dynamic`; verify with long agent runs early (T10); keep legacy server runnable until verified |
| `ui` package transpilation / "use client" / dist-vs-src | Med | `transpilePackages`; add "use client" to Radix components (T03); consume `src` in dev |
| Module-scope browser globals break SSR | Med | Move `main.tsx` localStorage/document into client effects; mark workspace "use client" (T11) |
| xyflow SSR / hydration mismatch | Med | Render canvas client-only; guard with mount state if needed (T13) |
| API drift during dual-running | Med | Single source of truth via `packages/api-core` (Phase 2) |
| Playwright webServer retarget | Med | Stand up Next.js dev server in webServer config (T16) |
| Turbo build order with Next.js | Low | Add `next build` to turbo; `dependsOn ^build` for packages |

## Open Questions

1. Scope: full-stack Next.js (assumed) vs frontend-only keeping Fastify?
2. Deployment: self-hosted Node (assumed) vs Vercel/serverless (affects streaming)?
3. Strategy: incremental coexistence (assumed) vs big-bang rewrite?
4. Is extracting `packages/api-core` acceptable, or copy services into the Next.js app?
5. Next.js version pinned (latest 15.x)? App Router confirmed over Pages Router?
6. Keep the legacy Fastify server runnable until cutover, or delete early?
7. Persistence: `LANGGRAPH_VIEW_DATA_DIR`/workspace.json path unchanged in container?
