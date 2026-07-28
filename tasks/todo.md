# Task List: langgraph-view

All commands run from `view/`. Every task must preserve a green build and leave
`cli/` untouched.

## T01: Scaffold the workspace — Complete

**Description:** Create the pnpm/Turborepo-style workspace, strict shared
TypeScript configuration, application/package manifests, and root scripts.

**Acceptance criteria:**
- [x] All specified apps and packages resolve through workspace imports.
- [x] Clean install, development startup, and production build commands exist.
- [x] No file under `cli/` changes.

**Verification:**
- [x] `pnpm install --frozen-lockfile`
- [x] `pnpm build && pnpm typecheck`

**Dependencies:** None  
**Files likely touched:** `view/package.json`, `view/pnpm-workspace.yaml`,
`view/tsconfig.json`, `view/turbo.json`, `view/pnpm-lock.yaml`  
**Estimated scope:** Medium (5 files)

**Implementation note:** Delivered as T01a (root orchestration), T01b
(application boundaries), and T01c (shared package boundaries) so every
increment remained independently buildable and reviewable.

## T02: Establish quality and test gates — Complete

**Description:** Configure linting, formatting, Vitest, coverage thresholds, and
the composite verification command.

**Acceptance criteria:**
- [x] Lint, format check, typecheck, unit test, and coverage commands fail
  correctly on violations.
- [x] Core-package coverage gates are set to 90% line and branch coverage.
- [x] Generated shadcn code exclusions are explicit and narrow.

**Verification:**
- [x] `pnpm lint && pnpm format:check && pnpm test -- --coverage`
- [x] `pnpm verify`

**Dependencies:** T01  
**Files likely touched:** `view/eslint.config.js`, `view/prettier.config.mjs`,
`view/vitest.config.ts`, `view/scripts/verify-cli-readonly.mjs`,
`view/package.json`  
**Estimated scope:** Medium (5 files)

## T03: Build the bilingual application shell — Complete

**Description:** Add Tailwind CSS, shadcn/ui foundations, responsive navigation,
theme tokens, and typed English/Chinese catalogs.

**Acceptance criteria:**
- [x] Shell supports keyboard navigation, light/dark themes, and responsive
  layouts.
- [x] Language switching covers every visible shell message and persists as a
  preference.
- [x] Catalog parity validation fails on missing keys.

**Verification:**
- [x] `pnpm --filter @langgraph-view/web test`
- [x] Manual check: switch locale/theme at 320, 768, 1024, and 1440 pixels.

**Dependencies:** T01, T02  
**Files likely touched:** `view/apps/web/src/app.tsx`,
`view/apps/web/src/styles.css`, `view/packages/ui/src/index.ts`,
`view/packages/i18n/src/index.ts`, `view/packages/i18n/src/catalogs.ts`  
**Estimated scope:** Medium (5 files)

## Checkpoint A1: Foundation

- [x] `pnpm verify` passes from a clean install.
- [x] The bilingual shell is accessible by keyboard.
- [ ] Project owner reviews the foundation before protocol work continues.

## T04: Define normalized LangGraph contracts — Complete

**Description:** Create validated domain models, capability flags, adapter
interfaces, diagnostics, and sanitized contract fixtures.

**Acceptance criteria:**
- [x] External payloads are parsed with Zod before reaching domain code.
- [x] Capabilities cover discovery, streaming, interrupt, state update, resume,
  replay, and fork.
- [x] A sanitized fixture derived from the documented `0.11.2` reference
  contract is accompanied by Python, JavaScript, and unsupported variants.

**Verification:**
- [x] `pnpm --filter @langgraph-view/langgraph-client test`
- [x] `pnpm --filter @langgraph-view/langgraph-client typecheck`

**Dependencies:** T02  
**Files likely touched:** `view/packages/langgraph-client/src/contracts.ts`,
`view/packages/langgraph-client/src/adapter.ts`,
`view/packages/langgraph-client/src/capabilities.ts`,
`view/packages/langgraph-client/src/contracts.test.ts`,
`view/tests/fixtures/langgraph-contracts.json`  
**Estimated scope:** Medium (5 files)

## T05: Deliver secure connection setup — Complete

**Description:** Implement server-side connection creation and capability
handshake with credential isolation, plus the connection form and status UI.

**Acceptance criteria:**
- [x] Local, Docker, and remote URLs can be validated and tested.
- [x] Secrets remain server-side and are redacted from responses/logs.
- [x] Failed/limited connections return localized, stable diagnostics.

**Verification:**
- [x] `pnpm --filter @langgraph-view/server test`
- [x] Manual check: add valid, invalid, and capability-limited connections.

**Dependencies:** T03, T04  
**Files likely touched:** `view/apps/server/src/routes/connections.ts`,
`view/apps/server/src/services/connections.ts`,
`view/apps/web/src/features/connections/connection-form.tsx`,
`view/apps/web/src/features/connections/connection-api.ts`,
`view/tests/integration/connections.test.ts`  
**Estimated scope:** Medium (5 files)

## T06: Discover and visualize graphs

**Description:** Add graph discovery and an interactive React Flow canvas with
selection, search, zoom, minimap, and persisted local layout.

**Acceptance criteria:**
- [x] Users can select a discovered graph and see normalized nodes and edges.
- [x] Search, keyboard selection, zoom, fit-view, and minimap work.
- [x] Unsupported or malformed graph data shows a recoverable diagnostic.

**Verification:**
- [x] `pnpm --filter web test -- graph`
- [ ] Manual check: render Python and JavaScript fixture graphs.

**Dependencies:** T05  
**Files likely touched:** `view/apps/server/src/routes/graphs.ts`,
`view/apps/web/src/features/graphs/graph-page.tsx`,
`view/apps/web/src/features/graphs/graph-canvas.tsx`,
`view/apps/web/src/features/graphs/graph-api.ts`,
`view/apps/web/src/features/graphs/graph-canvas.test.tsx`  
**Estimated scope:** Medium (5 files)

## Checkpoint A2: First vertical slice

- [x] `pnpm verify` passes.
- [x] A local fixture connection discovers and renders a graph.
- [x] Capability limitations are visible in both languages.

## T07: Implement the debugger state machine

**Description:** Build a framework-independent, idempotent reducer for run,
stream, checkpoint, interrupt, reconnect, cancellation, and failure events.

**Acceptance criteria:**
- [x] Every legal transition has a typed event and deterministic result.
- [x] Duplicate/out-of-order events cannot corrupt state.
- [x] Illegal transitions produce stable diagnostics.

**Verification:**
- [x] `pnpm --filter debugger-core test -- --coverage`
- [x] Property/table-driven transition tests pass.

**Dependencies:** T04  
**Files likely touched:** `view/packages/debugger-core/src/types.ts`,
`view/packages/debugger-core/src/reducer.ts`,
`view/packages/debugger-core/src/selectors.ts`,
`view/packages/debugger-core/src/reducer.test.ts`  
**Estimated scope:** Medium (4 files)

## T08: Stream a run end to end

**Description:** Create threads, submit schema-aware input, relay SSE events,
and display live node status on the graph.

**Acceptance criteria:**
- [x] Users can create/select a thread and start a streamed run.
- [x] Events update graph nodes through the debugger reducer.
- [x] Invalid input and upstream failures remain recoverable.

**Verification:**
- [ ] `pnpm test:integration -- run-stream`
- [x] Manual check: run a fixture graph to completion.

**Dependencies:** T06, T07  
**Files likely touched:** `view/apps/server/src/routes/runs.ts`,
`view/apps/server/src/services/stream-relay.ts`,
`view/apps/web/src/features/runs/run-composer.tsx`,
`view/apps/web/src/features/runs/use-run-stream.ts`,
`view/tests/integration/run-stream.test.ts`  
**Estimated scope:** Medium (5 files)

## T09: Add timeline and run inspection

**Description:** Provide a virtualized event timeline and panels for node
input/output, state, errors, metadata, timing, logs, and usage.

**Acceptance criteria:**
- [ ] Selecting an event or node reveals all available normalized details.
- [ ] Missing optional metrics are represented explicitly.
- [ ] Large payload rendering remains responsive and copyable.

**Verification:**
- [ ] `pnpm --filter web test -- run-inspector`
- [ ] Manual check: inspect success, error, and large-payload fixtures.

**Dependencies:** T08  
**Files likely touched:** `view/apps/web/src/features/runs/run-timeline.tsx`,
`view/apps/web/src/features/runs/run-inspector.tsx`,
`view/apps/web/src/features/runs/payload-viewer.tsx`,
`view/apps/web/src/features/runs/run-inspector.test.tsx`  
**Estimated scope:** Medium (4 files)

## T10: Add cancellation and stream recovery

**Description:** Support run cancellation and cursor-based reconnection with
bounded backoff and event deduplication.

**Acceptance criteria:**
- [ ] Active runs can be cancelled with clear terminal state.
- [ ] Dropped streams reconnect without duplicate applied events.
- [ ] Exhausted retries provide a manual recovery action.

**Verification:**
- [ ] `pnpm test:integration -- stream-recovery`
- [ ] Fault-injection test covers disconnect, replay, and cancellation races.

**Dependencies:** T08  
**Files likely touched:** `view/apps/server/src/services/stream-relay.ts`,
`view/apps/server/src/routes/runs.ts`,
`view/apps/web/src/features/runs/use-run-stream.ts`,
`view/packages/debugger-core/src/reducer.ts`,
`view/tests/integration/stream-recovery.test.ts`  
**Estimated scope:** Medium (5 files)

## Checkpoint B: Run and inspect

- [ ] `pnpm verify` passes.
- [ ] Playwright smoke journey completes one run and inspects every step.
- [ ] Forced disconnection recovers without duplicate events.

## T11: Add interrupt and step controls

**Description:** Map supported interrupt/resume capabilities to node-boundary
pause, continue, step-over, and stop controls.

**Acceptance criteria:**
- [ ] Controls are enabled only when negotiated capabilities and run state allow.
- [ ] A step advances exactly one graph execution boundary.
- [ ] Unsupported semantics show a localized explanation.

**Verification:**
- [ ] `pnpm test:integration -- debugger-controls`
- [ ] Manual check: interrupt and step through a capability-enabled fixture.

**Dependencies:** T08, T10  
**Files likely touched:** `view/apps/server/src/routes/debugger.ts`,
`view/apps/web/src/features/debugger/debug-toolbar.tsx`,
`view/apps/web/src/features/debugger/use-debug-actions.ts`,
`view/packages/debugger-core/src/reducer.ts`,
`view/tests/integration/debugger-controls.test.ts`  
**Estimated scope:** Medium (5 files)

## T12: Show checkpoint history and state diffs

**Description:** Load checkpoint history, select ancestors, and compare
schema-aware state changes side by side.

**Acceptance criteria:**
- [ ] Checkpoint ancestry and active position are visible.
- [ ] Added, removed, and changed state paths are distinguishable.
- [ ] Large histories and states are virtualized.

**Verification:**
- [ ] `pnpm --filter web test -- checkpoint`
- [ ] Manual check: inspect branched and large-state fixtures.

**Dependencies:** T09, T11  
**Files likely touched:** `view/apps/server/src/routes/checkpoints.ts`,
`view/apps/web/src/features/debugger/checkpoint-history.tsx`,
`view/apps/web/src/features/debugger/state-diff.tsx`,
`view/packages/debugger-core/src/state-diff.ts`,
`view/packages/debugger-core/src/state-diff.test.ts`  
**Estimated scope:** Medium (5 files)

## T13: Edit, resume, replay, and fork checkpoints

**Description:** Add validated state editing and confirmed destructive actions
for resume, replay, and time-travel forks.

**Acceptance criteria:**
- [ ] State edits are schema-validated and previewed before submission.
- [ ] Resume/replay/fork actions preserve original history and require
  confirmation.
- [ ] Resulting thread/run lineage is visible.

**Verification:**
- [ ] `pnpm test:integration -- checkpoint-mutations`
- [ ] Playwright covers edit, resume, replay, fork, and rejection paths.

**Dependencies:** T12  
**Files likely touched:** `view/apps/server/src/routes/checkpoints.ts`,
`view/apps/web/src/features/debugger/state-editor.tsx`,
`view/apps/web/src/features/debugger/checkpoint-actions.tsx`,
`view/apps/web/src/features/debugger/confirmation-dialog.tsx`,
`view/tests/integration/checkpoint-mutations.test.ts`  
**Estimated scope:** Medium (5 files)

## T14: Persist safe workspace metadata

**Description:** Implement replaceable local file/SQLite storage for connection
metadata, preferences, and graph layouts, excluding runtime truth and plaintext
secrets.

**Acceptance criteria:**
- [ ] Restart preserves non-secret workspace settings and layout.
- [ ] Storage versioning supports forward migrations and recovery.
- [ ] Runtime thread/run/checkpoint data is not treated as authoritative.

**Verification:**
- [ ] `pnpm --filter server test -- workspace-store`
- [ ] Restart integration test confirms persistence and secret exclusion.

**Dependencies:** T05, T06  
**Files likely touched:** `view/apps/server/src/storage/workspace-store.ts`,
`view/apps/server/src/storage/sqlite-store.ts`,
`view/apps/server/src/storage/migrations.ts`,
`view/apps/server/src/storage/workspace-store.test.ts`  
**Estimated scope:** Medium (4 files)

## Checkpoint C: Complete debugger

- [ ] `pnpm verify && pnpm test:e2e -- debugger`
- [ ] Full pause/step/edit/resume/replay/fork journey passes in both languages.
- [ ] Project owner reviews behavior before hardening begins.

## T15: Meet scale and accessibility budgets

**Description:** Optimize graph layout and payload/history rendering, then
enforce WCAG-oriented keyboard, focus, contrast, and reduced-motion behavior.

**Acceptance criteria:**
- [ ] A 1,000-node performance fixture remains interactive.
- [ ] Long timelines/payloads do not block the main thread.
- [ ] Automated accessibility checks and manual keyboard journeys pass.

**Verification:**
- [ ] `pnpm test:e2e -- performance accessibility`
- [ ] Record performance budgets on the representative test machine.

**Dependencies:** T06, T09, T12  
**Files likely touched:** `view/apps/web/src/features/graphs/graph-canvas.tsx`,
`view/apps/web/src/features/runs/payload-viewer.tsx`,
`view/apps/web/src/features/runs/run-timeline.tsx`,
`view/tests/e2e/accessibility.spec.ts`,
`view/tests/e2e/performance.spec.ts`  
**Estimated scope:** Medium (5 files)

## T16: Harden security and observability

**Description:** Add SSRF defenses, encrypted secret storage, structured
redacted diagnostics, and OpenTelemetry-compatible instrumentation.

**Acceptance criteria:**
- [ ] URL validation blocks loopback/private rebinding except explicitly allowed
  local targets.
- [ ] Persisted secrets are encrypted and all telemetry is redacted.
- [ ] Requests, streams, failures, and reconnects emit stable diagnostics.

**Verification:**
- [ ] `pnpm test:integration -- security observability`
- [ ] Security tests cover malicious URLs, headers, payloads, and log leakage.

**Dependencies:** T05, T08, T13, T14  
**Files likely touched:** `view/apps/server/src/security/outbound-policy.ts`,
`view/apps/server/src/security/secret-store.ts`,
`view/apps/server/src/observability/telemetry.ts`,
`view/apps/server/src/app.ts`,
`view/tests/integration/security.test.ts`  
**Estimated scope:** Medium (5 files)

## T17: Validate compatibility and critical E2E journeys

**Description:** Build deterministic LangGraph fixture services, record the
tested CLI/API capability matrix, and cover critical bilingual user journeys.

**Acceptance criteria:**
- [ ] Python and JavaScript fixtures exercise full and limited capabilities.
- [ ] Compatibility documentation names every tested variant and limitation.
- [ ] Critical English and Chinese Playwright journeys pass in supported
  browsers.

**Verification:**
- [ ] `pnpm test:integration && pnpm test:e2e`
- [ ] Review generated compatibility report for unsanitized data.

**Dependencies:** T13, T15, T16  
**Files likely touched:** `view/tests/fixtures/server.ts`,
`view/tests/e2e/debugger.spec.ts`,
`view/tests/e2e/locales.spec.ts`,
`view/playwright.config.ts`,
`view/docs/compatibility.md`  
**Estimated scope:** Medium (5 files)

## T18: Package and release

**Description:** Add production container packaging, health checks, Compose
example, operator documentation, and final clean-checkout verification.

**Acceptance criteria:**
- [ ] OCI image runs as non-root with health/readiness checks.
- [ ] Docker Compose connects to a representative LangGraph service.
- [ ] Release checklist covers configuration, secrets, rollback, and known
  limitations.

**Verification:**
- [ ] `pnpm verify && pnpm test:e2e`
- [ ] Build and smoke-test the production container from a clean checkout.
- [ ] Verify no `cli/` file differs from the starting snapshot.

**Dependencies:** T01–T17  
**Files likely touched:** `view/Dockerfile`, `view/compose.yaml`,
`view/.dockerignore`, `view/docs/deployment.md`, `view/docs/release-checklist.md`  
**Estimated scope:** Medium (5 files)

## Checkpoint D: Release candidate

- [ ] Every specification success criterion has evidence.
- [ ] All quality, coverage, security, accessibility, and performance gates pass.
- [ ] English and Chinese flows are equivalent.
- [ ] `cli/` is unchanged.
- [ ] Project owner approves the release candidate.
