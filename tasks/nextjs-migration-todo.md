# Task List: Next.js Migration

All commands run from `view/`. Every task must preserve a green build and leave
`cli/` untouched. See `nextjs-migration-plan.md` for architecture decisions and
phase checkpoints. Defaults assumed (adjustable): full-stack Next.js App Router,
self-hosted Node runtime, incremental coexistence.

## T01: Scaffold the Next.js app

**Description:** Create `apps/web-next` as a Next.js App Router app (TypeScript,
Node runtime by default), register it in the pnpm workspace and turbo, and
configure `next.config` with `transpilePackages` for `ui`, `i18n`,
`langgraph-client`, and `debugger-core`.

**Acceptance criteria:**
- [ ] `next build` succeeds and `next dev` serves a default page on :3000
- [ ] `pnpm typecheck` and `pnpm lint` are green
- [ ] turbo `dev`/`build` include the new app

**Verification:**
- [ ] Build: `pnpm --filter @langgraph-view/web-next build`
- [ ] Type/lint: `pnpm typecheck`; `pnpm lint`

**Dependencies:** None

**Files likely touched:**
- `apps/web-next/package.json`
- `apps/web-next/next.config.ts`
- `apps/web-next/tsconfig.json`
- `apps/web-next/app/layout.tsx`
- `apps/web-next/app/page.tsx`
- `pnpm-workspace.yaml`, `turbo.json`, `view/package.json`

**Estimated scope:** Medium

## T02: Port global styles, fonts, and root layout

**Description:** Move the Tailwind 4 setup, `styles.css` design tokens, the IBM
Plex font, and document metadata/title into `app/layout.tsx`; render a styled
blank page.

**Acceptance criteria:**
- [ ] Page renders with themed background (dark/light tokens)
- [ ] Favicon and title are set
- [ ] `pnpm build` is green

**Verification:**
- [ ] Build: `pnpm --filter @langgraph-view/web-next build`
- [ ] Manual: page has themed background

**Dependencies:** T01

**Files likely touched:**
- `apps/web-next/app/layout.tsx`
- `apps/web-next/app/globals.css`
- `apps/web-next/app/page.tsx`
- `apps/web/src/styles.css` (reference only)

**Estimated scope:** Small

## T03: Make ui components client-safe

**Description:** Add `"use client"` to the interactive `ui` components
(Radix-based: dropdown-menu, select, tabs, checkbox, collapsible, etc.) and
verify the `ui` package imports and renders inside Next.js.

**Acceptance criteria:**
- [ ] A sample `ui` component renders in the blank page with no SSR error
- [ ] `next build` succeeds with no transpile errors

**Verification:**
- [ ] Build: `pnpm --filter @langgraph-view/web-next build`
- [ ] Manual: render a `Button` / `Select`

**Dependencies:** T01, T02

**Files likely touched:**
- `packages/ui/src/components/ui/*.tsx`
- `packages/ui/src/index.ts`
- `apps/web-next/app/page.tsx`

**Estimated scope:** Small

## T04: Extract connection layer into packages/api-core

**Description:** Create `packages/api-core`; move `connection-store`,
`connection-service`, `connection-policy`, and `upstream-transport` (plus tests)
from `apps/server/src`; rewire the Fastify `app.ts` to import from `api-core`.

**Acceptance criteria:**
- [ ] Fastify server tests pass unchanged
- [ ] `api-core` builds and exports the connection layer
- [ ] `pnpm typecheck` is green

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/server test`
- [ ] Build: `pnpm --filter @langgraph-view/api-core build`

**Dependencies:** None

**Files likely touched:**
- `packages/api-core/package.json`, `tsconfig.json`
- `packages/api-core/src/connections/*`
- `apps/server/src/app.ts`
- `apps/server/src/connections/*` (removed)

**Estimated scope:** Medium

## T05: Extract graph + thread + checkpoint services

**Description:** Move `graph-service`, `thread-service`, and `checkpoint-service`
(plus tests) into `packages/api-core`; rewire Fastify.

**Acceptance criteria:**
- [ ] Server tests pass; `api-core` builds
- [ ] No behavior change in the legacy server

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/server test`
- [ ] Build: `pnpm --filter @langgraph-view/api-core build`

**Dependencies:** T04

**Files likely touched:**
- `packages/api-core/src/{graphs,threads,checkpoints}/*`
- `apps/server/src/app.ts`
- `apps/server/src/{graphs,threads,checkpoints}/*` (removed)

**Estimated scope:** Medium

## T06: Extract run + interrupt + workspace + telemetry + security services

**Description:** Move `run-service`, `run-params`, `interrupt-service`,
`workspace-store`, `telemetry`, and `secret-store` (plus tests) into
`packages/api-core`; rewire Fastify. After this, `apps/server` keeps only
`app.ts`/`main.ts`/`static-web.ts` as the Fastify adapter.

**Acceptance criteria:**
- [ ] All server tests pass; `api-core` is the single source of server logic
- [ ] Fastify still serves the legacy app end-to-end

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/server test`
- [ ] Build: `pnpm --filter @langgraph-view/api-core build`; `pnpm typecheck`

**Dependencies:** T05

**Files likely touched:**
- `packages/api-core/src/{runs,storage,observability,security}/*`
- `apps/server/src/app.ts`
- `apps/server/src/{runs,storage,observability,security}/*` (removed)

**Estimated scope:** Medium

## T07: Migrate simple/workspace API routes to Route Handlers

**Description:** Implement Route Handlers for `/api/health`,
`/api/diagnostics`, `/api/workspace` (GET/PUT), and
`/api/workspace/preferences`; add the security response headers via
`next.config` (or middleware). Port the matching assertions from `app.test.ts`.

**Acceptance criteria:**
- [ ] Routes respond identically to Fastify (status + body + headers)
- [ ] Security headers are present on responses
- [ ] Contract tests pass against `next dev`

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: `curl http://127.0.0.1:3000/api/health`

**Dependencies:** T03, T06

**Files likely touched:**
- `apps/web-next/app/api/health/route.ts`
- `apps/web-next/app/api/diagnostics/route.ts`
- `apps/web-next/app/api/workspace/route.ts`
- `apps/web-next/app/api/workspace/preferences/route.ts`
- `apps/web-next/next.config.ts`

**Estimated scope:** Medium

## T08: Migrate connections + graphs routes to Route Handlers

**Description:** Implement Route Handlers for connections (CRUD/search/discovery)
and graphs (list/topology/schema) using `api-core`; port contract tests.

**Acceptance criteria:**
- [ ] Connection and graph endpoints match Fastify behavior
- [ ] Contract tests pass

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: connect + load topology/schema

**Dependencies:** T07

**Files likely touched:**
- `apps/web-next/app/api/connections/.../route.ts`
- `apps/web-next/app/api/connections/.../graphs/.../route.ts`

**Estimated scope:** Medium

## T09: Migrate threads + checkpoints routes to Route Handlers

**Description:** Implement Route Handlers for threads (list/state) and
checkpoints (get/fork/patch) using `api-core`; port contract tests.

**Acceptance criteria:**
- [ ] Thread and checkpoint endpoints match Fastify behavior
- [ ] Contract tests pass

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`

**Dependencies:** T07

**Files likely touched:**
- `apps/web-next/app/api/connections/.../threads/.../route.ts`
- `apps/web-next/app/api/connections/.../checkpoints/.../route.ts`

**Estimated scope:** Medium

## T10: Migrate streaming routes to Route Handlers (SSE)

**Description:** Implement streaming Route Handlers (Node runtime,
`force-dynamic`) for `runs/stream`, `checkpoint-runs/stream`,
`interrupts/resume/stream`, `runs/:runId/stream` (reconnect), and
`runs/:runId/cancel`. Pipe upstream SSE via `ReadableStream` and cancel the
upstream when the client disconnects.

**Acceptance criteria:**
- [ ] A live run streams events end-to-end through Next.js
- [ ] Cancel stops the run; reconnect resumes by `lastEventId`
- [ ] No buffering/truncation on a long run

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: run against the mock/fixture upstream; verify a long stream

**Dependencies:** T08, T09

**Files likely touched:**
- `apps/web-next/app/api/connections/.../runs/stream/route.ts`
- `apps/web-next/app/api/connections/.../runs/:runId/stream/route.ts`
- `apps/web-next/app/api/connections/.../runs/:runId/cancel/route.ts`
- `apps/web-next/app/api/connections/.../interrupts/resume/stream/route.ts`
- `apps/web-next/app/api/connections/.../checkpoint-runs/stream/route.ts`

**Estimated scope:** Medium

## T11: Port providers and the app shell skeleton

**Description:** Port the i18n provider, `QueryClientProvider`, and theme/locale
bootstrap (move `localStorage`/`document` access into client effects), and a
minimal `app/page.tsx` rendering `<AppShell/>` as `"use client"`.

**Acceptance criteria:**
- [ ] App shell mounts with providers; theme and locale toggles work
- [ ] No SSR/hydration errors; build is green

**Verification:**
- [ ] Build: `pnpm --filter @langgraph-view/web-next build`
- [ ] Manual: header renders; theme switches

**Dependencies:** T03, T07

**Files likely touched:**
- `apps/web-next/app/page.tsx`
- `apps/web-next/src/app/app-shell.tsx`
- `apps/web-next/src/providers.tsx`

**Estimated scope:** Medium

## T12: Port connection-management features

**Description:** Port `connection-address-bar`, `connection-address`,
`connection-api`, and the thread-selector wiring; verify the connection flow
against the Next.js API.

**Acceptance criteria:**
- [ ] User can add/select a connection and discover graphs in the Next.js app

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: connect flow

**Dependencies:** T11, T08

**Files likely touched:**
- `apps/web-next/src/features/connections/*`
- `apps/web-next/src/features/threads/thread-selector.tsx`

**Estimated scope:** Medium

## T13: Port graph canvas and breakpoints

**Description:** Port `graph-canvas`, `langgraph-node`, `graph-layout`,
`graph-node-state`, `breakpoint-model`, and `workspace-split`; render the
`@xyflow/react` canvas client-side.

**Acceptance criteria:**
- [ ] Graph topology renders; node states reflect run/historical state
- [ ] Breakpoints apply; no hydration errors

**Verification:**
- [ ] Build: `pnpm --filter @langgraph-view/web-next build`
- [ ] Manual: canvas renders; breakpoints apply

**Dependencies:** T12

**Files likely touched:**
- `apps/web-next/src/features/graphs/*`
- `apps/web-next/src/features/workspace/*`

**Estimated scope:** Medium

## T14: Port run composer, input editor, and streaming UI

**Description:** Port `run-composer`, `run-input-*`, `run-panel`, `run-stream`,
`stream-recovery`, `run-timeline`, and `trace-*` components; consume the
Next.js streaming API.

**Acceptance criteria:**
- [ ] Submit starts a run that streams into the timeline
- [ ] Stop cancels the run; trace explorer shows events; input editor validates

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: run + stop + trace

**Dependencies:** T10, T13

**Files likely touched:**
- `apps/web-next/src/features/runs/*`

**Estimated scope:** Medium

## T15: Port interrupts, HITL, and the debugger/trace panels

**Description:** Port `interrupt-*`, `checkpoint-resume-*`, `debugger/*`
(state-diff, json-tree, checkpoint-panel, payload-viewer), and the
interaction/live-run trace models.

**Acceptance criteria:**
- [ ] Interrupts resume; checkpoint resume works
- [ ] State diff and JSON tree render; full workspace is functional

**Verification:**
- [ ] Tests: `pnpm --filter @langgraph-view/web-next test`
- [ ] Manual: HITL resume flow

**Dependencies:** T14

**Files likely touched:**
- `apps/web-next/src/features/interrupts/*`
- `apps/web-next/src/features/debugger/*`

**Estimated scope:** Medium

## T16: Retarget Playwright e2e to the Next.js dev server

**Description:** Update `playwright.config` `webServer` to run the Next.js dev
server (:3000) instead of Vite (:5173) + Fastify; keep the mock upstream
fixture; ensure the e2e suite passes.

**Acceptance criteria:**
- [ ] `pnpm test:e2e` passes against the Next.js app

**Verification:**
- [ ] E2E: `pnpm test:e2e`

**Dependencies:** T15

**Files likely touched:**
- `playwright.config.ts`
- `tests/e2e/*`
- `tests/fixtures/*`

**Estimated scope:** Medium

## T17: Port vitest web component tests

**Description:** Move the `apps/web` vitest component tests (app-shell, run-*,
etc.) into `apps/web-next`; adjust jsdom setup; ensure typecheck + lint + test
pass.

**Acceptance criteria:**
- [ ] Ported tests pass
- [ ] `pnpm typecheck`, `pnpm lint`, `pnpm test` are green

**Verification:**
- [ ] Tests: `pnpm test`; `pnpm typecheck`; `pnpm lint`

**Dependencies:** T15

**Files likely touched:**
- `apps/web-next/src/**/*.test.tsx`
- `vitest.config.ts`

**Estimated scope:** Medium

## T18: Cutover - replace legacy apps

**Description:** Make `apps/web-next` the primary app (rename to `apps/web` or
repoint scripts), remove the legacy Vite app and the Fastify server (logic now
in `api-core` + Next.js), and update turbo/scripts/Dockerfile/compose to run
`next start` on :3030 with an updated healthcheck.

**Acceptance criteria:**
- [ ] A single Next.js app serves UI + API on :3030
- [ ] Legacy apps removed; `pnpm build` produces a runnable artifact

**Verification:**
- [ ] Build: `pnpm build`
- [ ] Docker: `docker build`; `docker compose up` smoke

**Dependencies:** T16, T17

**Files likely touched:**
- `apps/web/*`, `apps/server/*` (removed)
- `turbo.json`, `view/package.json`
- `Dockerfile`, `compose.yaml`, `scripts/dev.mjs`

**Estimated scope:** Medium

## T19: Final verification and container smoke test

**Description:** Run the full verify pipeline and a container smoke test;
confirm feature parity with the pre-migration app.

**Acceptance criteria:**
- [ ] `pnpm verify` is green
- [ ] Docker image builds and serves `/api/health` + UI
- [ ] Core flows work end-to-end

**Verification:**
- [ ] Verify: `pnpm verify`
- [ ] Smoke: `docker compose up` + manual check

**Dependencies:** T18

**Files likely touched:**
- none (verification only)

**Estimated scope:** Small
