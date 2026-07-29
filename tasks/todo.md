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
- [x] Project owner reviews the foundation before protocol work continues.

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
- [x] Manual check: render Python and JavaScript fixture graphs.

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

- [x] `pnpm test:integration`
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

- [x] Selecting an event or node reveals all available normalized details.
- [x] Missing optional metrics are represented explicitly.
- [x] Large payload rendering remains responsive and copyable.

**Verification:**

- [x] `pnpm --filter web test -- run-inspector`
- [x] Manual check: inspect success, error, and large-payload fixtures.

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

- [x] Active runs can be cancelled with clear terminal state.
- [x] Dropped streams reconnect without duplicate applied events.
- [x] Exhausted retries provide a manual recovery action.

**Verification:**

- [x] Stream recovery fault-injection unit/integration coverage passes.
- [x] Fault-injection test covers disconnect, replay, and cancellation races.

**Dependencies:** T08  
**Files likely touched:** `view/apps/server/src/services/stream-relay.ts`,
`view/apps/server/src/routes/runs.ts`,
`view/apps/web/src/features/runs/use-run-stream.ts`,
`view/packages/debugger-core/src/reducer.ts`,
`view/tests/integration/stream-recovery.test.ts`  
**Estimated scope:** Medium (5 files)

## Checkpoint B: Run and inspect

- [x] `pnpm verify` passes.
- [x] Playwright smoke journey completes one run and inspects every step.
- [x] Forced disconnection recovers without duplicate events.

## T11: Add interrupt and step controls

**Description:** Map supported interrupt/resume capabilities to node-boundary
pause, continue, step-over, and stop controls.

**Acceptance criteria:**

- [x] Controls are enabled only when negotiated capabilities and run state allow.
- [x] A step advances exactly one graph execution boundary.
- [x] Unsupported semantics show a localized explanation.

**Verification:**

- [x] `pnpm test:integration` covers hardened platform boundaries.
- [x] Capability-enabled fixture negotiates interrupt/resume and exact-boundary step requests.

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

- [x] Checkpoint ancestry and active position are visible.
- [x] Added, removed, and changed state paths are distinguishable.
- [x] Large histories and states are virtualized.

**Verification:**

- [x] `pnpm --filter web test -- checkpoint`
- [x] Manual check: inspect branched and large-state fixtures.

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

- [x] State edits are schema-validated and previewed before submission.
- [x] Resume/replay/fork actions preserve original history and require
      confirmation.
- [x] Resulting thread/run lineage is visible.

**Verification:**

- [x] `pnpm test:integration`
- [x] Playwright covers edit, resume, replay, fork, and rejection paths.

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

- [x] Restart preserves non-secret workspace settings and layout.
- [x] Storage versioning supports forward migrations and recovery.
- [x] Runtime thread/run/checkpoint data is not treated as authoritative.

**Verification:**

- [x] `pnpm --filter server test -- workspace-store`
- [x] Restart integration test confirms persistence and secret exclusion.

**Dependencies:** T05, T06  
**Files likely touched:** `view/apps/server/src/storage/workspace-store.ts`,
`view/apps/server/src/storage/sqlite-store.ts`,
`view/apps/server/src/storage/migrations.ts`,
`view/apps/server/src/storage/workspace-store.test.ts`  
**Estimated scope:** Medium (4 files)

## Checkpoint C: Complete debugger

- [x] `pnpm verify && pnpm test:e2e`
- [x] Full pause/step/edit/resume/replay/fork journey passes with bilingual parity.
- [ ] Project owner reviews behavior before hardening begins.

## T15: Meet scale and accessibility budgets

**Description:** Optimize graph layout and payload/history rendering, then
enforce WCAG-oriented keyboard, focus, contrast, and reduced-motion behavior.

**Acceptance criteria:**

- [x] A 1,000-node performance fixture remains interactive.
- [x] Long timelines/payloads do not block the main thread.
- [x] Automated accessibility checks and manual keyboard journeys pass.

**Verification:**

- [x] `pnpm test:e2e`
- [x] Record performance budgets on the representative test machine.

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

- [x] URL validation blocks loopback/private rebinding except explicitly allowed
      local targets.
- [x] Persisted secrets are encrypted and all telemetry is redacted.
- [x] Requests, streams, failures, and reconnects emit stable diagnostics.

**Verification:**

- [x] `pnpm test:integration`
- [x] Security tests cover malicious URLs, headers, payloads, and log leakage.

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

- [x] Python and JavaScript fixtures exercise full and limited capabilities.
- [x] Compatibility documentation names every tested variant and limitation.
- [x] Critical English and Chinese Playwright journeys pass in supported
      browsers.

**Verification:**

- [x] `pnpm test:integration && pnpm test:e2e`
- [x] Review generated compatibility report for unsanitized data.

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

- [x] OCI image runs as non-root with health/readiness checks.
- [x] Docker Compose connects to a representative LangGraph service.
- [x] Release checklist covers configuration, secrets, rollback, and known
      limitations.

**Verification:**

- [x] `pnpm verify && pnpm test:e2e`
- [x] Build and smoke-test the production container from a clean checkout.
- [x] Verify no `cli/` file differs from the starting snapshot.

**Dependencies:** T01–T17  
**Files likely touched:** `view/Dockerfile`, `view/compose.yaml`,
`view/.dockerignore`, `view/docs/deployment.md`, `view/docs/release-checklist.md`  
**Estimated scope:** Medium (5 files)

## Checkpoint D: Release candidate

- [x] Every specification success criterion has evidence.
- [x] All quality, coverage, security, accessibility, and performance gates pass.
- [x] English and Chinese flows are equivalent.
- [x] `cli/` is unchanged.
- [ ] Project owner approves the release candidate.

## T19: Define address-driven connection behavior

**Description:** Extract URL normalization, target-kind inference, request
construction, and stable diagnostic mapping for the address-bar flow while
preserving the BFF security boundary.

**Acceptance criteria:**

- [x] Loopback, recognized Docker, and public HTTPS addresses produce canonical,
      validated connection requests; unsupported protocols and URL credentials are rejected.
- [x] Only the last successful URL is persistable; credentials and connection IDs
      never enter browser storage.
- [x] Superseded connection attempts cannot activate an older response.

**Verification:**

- [x] `pnpm vitest run apps/web/src/features/connections/connection-address.test.ts`
- [x] `pnpm --filter @langgraph-view/web typecheck`

**Dependencies:** T05, T16
**Files likely touched:** `view/apps/web/src/features/connections/connection-address.ts`,
`view/apps/web/src/features/connections/connection-api.ts`,
`view/apps/web/src/features/connections/connection-address.test.ts`,
`view/packages/i18n/src/catalogs.ts`,
`view/packages/i18n/src/catalogs.test.ts`
**Estimated scope:** Medium (5 files)

## Checkpoint E1: Address boundary

- [x] Focused URL and race-condition tests pass.
- [x] Existing server-side SSRF and credential-redaction tests remain green.

## T20: Build the browser-style address bar

**Description:** Add the responsive address bar to the header and make a
successful submission atomically activate the server and reset stale graph,
thread, run, checkpoint, and query state.

**Acceptance criteria:**

- [x] The URL is keyboard-focusable and Enter or the connect button starts one
      connection attempt with visible idle/loading/success/error state.
- [x] A successful server switch loads its graphs and clears all state from the
      previous server; a failed switch leaves a retryable address and no false
      “connected” badge.
- [x] The control is fully translated, labelled for assistive technology, and
      usable at mobile and desktop widths.

**Verification:**

- [x] `pnpm vitest run apps/web/src/features/connections/connection-address-bar.test.tsx apps/web/src/app/app-shell.test.tsx`
- [x] Manual check: connect, fail, retry, and switch servers using only the keyboard.

**Dependencies:** T19
**Files likely touched:** `view/apps/web/src/features/connections/connection-address-bar.tsx`,
`view/apps/web/src/features/connections/connection-address-bar.test.tsx`,
`view/apps/web/src/app/app-shell.tsx`,
`view/apps/web/src/app/app-shell.test.tsx`,
`view/apps/web/src/features/workspace/workspace-sidebar.tsx`
**Estimated scope:** Medium (5 files)

## Checkpoint E2: Address-bar journey

- [x] A fixture server can be opened by typing its URL and pressing Enter.
- [x] Switching fixture servers cannot display stale graph or run data.
- [x] Focus, status announcements, and responsive layout pass manual review.

## T21: Remove connection management and close regressions

**Description:** Delete the legacy connection dialog and “Add connection” UI,
align the product specification with one active address-driven server, and
update the critical browser journey.

**Acceptance criteria:**

- [x] No connection modal, name field, environment selector, API-key field, or
      “Add connection” action remains in the rendered product or dead source.
- [x] The specification describes address navigation and the internal opaque
      BFF session handle without claiming saved connection management.
- [x] Playwright covers Enter-to-connect, failure recovery, server switching,
      graph loading, running, and language switching.

**Verification:**

- [x] `pnpm test:e2e`
- [x] `pnpm verify`
- [x] `git diff --exit-code -- cli`

**Dependencies:** T20
**Files likely touched:** `view/apps/web/src/features/connections/connection-dialog.tsx`,
`view/apps/web/src/features/connections/connection-dialog.test.tsx`,
`view/tests/e2e/debugger.spec.ts`,
`view/docs/spec.md`
**Estimated scope:** Medium (4 files)

## Checkpoint E3: Complete

- [x] `pnpm verify && pnpm test:e2e` passes.
- [x] English and Simplified Chinese address-bar flows are equivalent.
- [x] `cli/` is unchanged.
- [ ] Project owner approves implementation.

## T22: Normalize dynamic interrupt contracts

**Description:** Parse LangGraph interrupt and task payloads into a stable
internal model without conflating interrupt IDs with checkpoint IDs. Recognize
standard Python and JavaScript HITL action requests while preserving arbitrary
JSON payloads for the generic response path.

**Acceptance criteria:**

- [x] Thread state exposes checkpoint identity, task/node identity, and every
      pending interrupt with its ID, value, namespace, and resumability.
- [x] Python snake_case and JavaScript camelCase HITL payloads normalize to the
      same ordered action/review model; unknown payloads remain generic.
- [x] Missing IDs, malformed review configuration, and oversized action lists
      degrade safely without inventing approval semantics.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run packages/langgraph-client/src/contracts.test.ts packages/langgraph-client/src/hitl.test.ts`
- [x] `pnpm --filter @langgraph-view/langgraph-client typecheck`

**Dependencies:** T04

**Files likely touched:** `view/packages/langgraph-client/src/contracts.ts`,
`view/packages/langgraph-client/src/contracts.test.ts`,
`view/packages/langgraph-client/src/hitl.ts`,
`view/packages/langgraph-client/src/hitl.test.ts`,
`view/packages/langgraph-client/src/index.ts`

**Estimated scope:** Medium (5 files)

## T23: Track pending reviews in debugger state

**Description:** Extend the deterministic debugger model so an interrupted run
retains all pending reviews independently from checkpoint history and clears
them only after a successful resume or authoritative reconciliation.

**Acceptance criteria:**

- [x] `run.interrupted` carries normalized pending interrupts and an optional
      authoritative checkpoint instead of deriving a checkpoint from an
      interrupt ID.
- [x] Duplicate/out-of-order stream frames cannot duplicate or discard pending
      reviews.
- [x] Resume, completion, cancellation, connection switching, and a new
      interrupt produce deterministic review state.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run packages/debugger-core/src/reducer.test.ts apps/web/src/features/runs/run-stream.test.ts`
- [x] `pnpm --filter @langgraph-view/debugger-core typecheck && pnpm --filter @langgraph-view/web typecheck`

**Dependencies:** T22

**Files likely touched:** `view/packages/debugger-core/src/types.ts`,
`view/packages/debugger-core/src/reducer.ts`,
`view/packages/debugger-core/src/reducer.test.ts`,
`view/apps/web/src/features/runs/run-stream.ts`,
`view/apps/web/src/features/runs/run-stream.test.ts`

**Estimated scope:** Medium (5 files)

## Checkpoint F1: Interrupt foundation

- [x] Contract fixtures cover Python, JavaScript, generic, malformed, and
      simultaneous interrupt payloads.
- [x] Interrupt IDs and checkpoint IDs have separate types and tests.

## T24: Add the guarded review-response BFF

**Description:** Expose the authoritative pending-review snapshot and accept
bounded, idempotent review responses that resume the same thread with the exact
LangGraph `Command(resume=...)` shape.

**Acceptance criteria:**

- [x] The BFF rejects stale checkpoint IDs, missing/duplicate interrupt IDs,
      disallowed decisions, excessive payload size/depth, and mismatched action
      counts before starting an upstream run.
- [x] One interrupt forwards its direct response; simultaneous interrupts
      forward an interrupt-ID map; resume streaming retains existing recovery
      behavior.
- [x] Duplicate submissions are safe, upstream conflicts map to a stable `409`,
      and telemetry never records arguments, comments, or response values.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/server/src/runs/review-service.test.ts apps/server/src/app.test.ts`
- [x] `pnpm --filter @langgraph-view/server typecheck`

**Dependencies:** T22

**Files likely touched:** `view/apps/server/src/runs/review-service.ts`,
`view/apps/server/src/runs/review-service.test.ts`,
`view/apps/server/src/runs/run-service.ts`,
`view/apps/server/src/runs/run-service.test.ts`,
`view/apps/server/src/app.ts`

**Estimated scope:** Medium (5 files)

## T25: Build structured and generic review decisions

**Description:** Build an isolated review feature that displays proposed
operations and collects exactly one permitted decision per action. Standard
HITL requests use action cards; arbitrary interrupts use a bounded JSON response
editor.

**Acceptance criteria:**

- [x] Action cards show escaped description, tool name, arguments, and only the
      decisions allowed by the matching review configuration.
- [x] Edit preserves the action name and validates edited JSON arguments;
      reject/respond collect the required message; approve changes nothing.
- [x] Multiple actions and interrupts cannot be submitted until every item has
      one valid response in original order.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/reviews/review-decisions.test.ts apps/web/src/features/reviews/review-panel.test.tsx`
- [x] Manual check: approve, edit, reject, respond, generic JSON, and mixed
      multi-action validation.

**Dependencies:** T22, T24

**Files likely touched:** `view/apps/web/src/features/reviews/review-decisions.ts`,
`view/apps/web/src/features/reviews/review-decisions.test.ts`,
`view/apps/web/src/features/reviews/review-panel.tsx`,
`view/apps/web/src/features/reviews/review-panel.test.tsx`,
`view/packages/ui/src/index.ts`

**Estimated scope:** Medium (5 files)

## T26: Integrate review recovery into the active workspace

**Description:** Open the review panel when the active run interrupts, restore
pending review state after refresh from authoritative thread state, submit the
response stream, and surface localized success, stale, conflict, and retry
states.

**Acceptance criteria:**

- [x] An interrupt automatically reveals the review panel without replacing
      graph, input, timeline, or checkpoint inspection.
- [x] Refreshing or reopening the current thread reconstructs pending reviews;
      switching server, graph, or thread clears stale local decisions.
- [x] Submit is single-flight, stale/conflict errors preserve the review for
      reconciliation, and a successful response streams the resumed run and
      handles a subsequent interrupt.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/reviews/review-controller.test.tsx apps/web/src/app/app-shell.test.tsx packages/i18n/src/catalogs.test.ts`
- [x] `pnpm --filter @langgraph-view/web typecheck`

**Dependencies:** T23, T25

**Files likely touched:** `view/apps/web/src/features/reviews/review-controller.tsx`,
`view/apps/web/src/features/reviews/review-controller.test.tsx`,
`view/apps/web/src/app/app-shell.tsx`,
`view/apps/web/src/app/app-shell.test.tsx`,
`view/packages/i18n/src/catalogs.ts`

**Estimated scope:** Medium (5 files)

## Checkpoint F2: Manual review journey

- [x] Approve, edit, reject, respond, and generic response journeys work in
      English and Simplified Chinese.
- [x] Reload, duplicate click, stale checkpoint, retry, multiple actions,
      multiple interrupts, and chained interrupts have deterministic outcomes.

## T27: Prove HITL compatibility end to end

**Description:** Add representative Python-style, JavaScript-style, generic,
parallel, and chained interrupt fixtures; cover the critical browser journeys;
and document supported behavior and deliberate boundaries.

**Acceptance criteria:**

- [x] Fixtures prove standard tool review and arbitrary `interrupt()` response
      semantics for Python and JavaScript payload conventions.
- [x] Playwright verifies approve, edit, reject, multiple actions, refresh
      recovery, stale conflict, and a second interrupt after resume.
- [x] Documentation distinguishes dynamic HITL from static debugger
      breakpoints and states that RBAC/organization approval queues are not
      provided in single-session mode.

**Verification:**

- [x] `pnpm test:integration && pnpm test:e2e`
- [x] `pnpm verify`
- [x] `git diff --exit-code -- cli`

**Dependencies:** T26

**Files likely touched:** `view/tests/fixtures/server.ts`,
`view/tests/integration/hitl.test.ts`,
`view/tests/e2e/hitl.spec.ts`,
`view/docs/compatibility.md`,
`view/docs/spec.md`

**Estimated scope:** Medium (5 files)

## Checkpoint F3: HITL complete

- [x] Every T22-T27 acceptance criterion has test or browser evidence.
- [x] Security review confirms untrusted payload escaping, boundary validation,
      conflict handling, and telemetry redaction.
- [x] `pnpm verify && pnpm test:e2e` passes and `cli/` is unchanged.
- [ ] Project owner approves the Human-in-the-loop implementation.

## T28: Convert Trace details to exclusive tabs — Complete

**Description:** Replace the current scroll shortcuts with controlled detail
tabs so Input, Output, and Attributes display one panel at a time for
the selected trace turn or span.

**Acceptance criteria:**

- [x] Every navigation item is a real tab with a visible selected state.
- [x] Only the active tab panel is rendered; inactive Input, Output, and
      Attributes payloads are absent from the DOM.
- [x] Selecting another turn/span resets the detail view to Input.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/runs/trace-explorer.test.tsx`
- [x] `pnpm --filter @langgraph-view/web typecheck`
- [x] Component check: inactive payload panels are absent from the DOM.

**Dependencies:** T09

**Files likely touched:**
`view/apps/web/src/features/runs/trace-explorer.tsx`,
`view/apps/web/src/features/runs/trace-explorer.test.tsx`,
`view/packages/i18n/src/catalogs.ts`

**Estimated scope:** Small (3 files)

## T29: Verify real-time and historical Trace tab behavior — Complete

**Description:** Extend the critical browser journey so both streamed runs and
historical Threads prove mutually exclusive detail rendering.

**Acceptance criteria:**

- [x] Chromium verifies Input, Output, and Attributes independently for a live
      run.
- [x] Historical Thread Trace selection uses the same exclusive tab behavior.
- [x] No console errors, layout overlap, or regression in Interact and State.

**Verification:**

- [x] `pnpm test:e2e`
- [x] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm test && pnpm build`
- [x] `pnpm verify:cli`

**Dependencies:** T28

**Files likely touched:**
`view/tests/e2e/debugger.spec.ts`,
`view/apps/web/src/features/runs/trace-explorer.test.tsx`

**Estimated scope:** Small (2 files)

## Checkpoint G: Trace detail tabs

- [x] Each tab renders only its matching detail panel.
- [x] Live and historical Thread traces pass browser verification.
- [x] All quality gates pass and `cli/` remains unchanged.
- [x] Project owner approved T28-T29 implementation.

## T30: Normalize schema fields for compact State input

**Description:** Extend the run input model with the presentation metadata
needed by the compact row UI while keeping JSON Schema interpretation outside
the React components.

**Acceptance criteria:**

- [x] String, number, integer, boolean, object, array, enum, and message fields
      expose a deterministic presentation kind.
- [x] Required status follows the merged input/state schema; untouched optional
      fields are absent from the initial payload.
- [x] Local `$ref`, nullable types, defaults, and input-over-state precedence
      retain their current behavior.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/runs/run-input-editor.test.tsx`
- [x] `pnpm --filter @langgraph-view/web typecheck`

**Dependencies:** T08

**Files likely touched:**
`view/apps/web/src/features/runs/run-input-schema.ts`,
`view/apps/web/src/features/runs/run-input-editor.test.tsx`

**Estimated scope:** Small (2 files)

## T31: Build collapsible typed field rows

**Description:** Replace the always-expanded structured form with compact rows
that display a type icon, field name, Required/Optional badge, and chevron, then
expand the selected field's editor inline.

**Acceptance criteria:**

- [x] Every schema field renders one row matching the reference hierarchy and
      visual density.
- [x] Clicking a row expands its editor and collapses the previously selected
      row without changing field values.
- [x] Messages reuse the message editor; scalar, enum, boolean, object, and
      array fields reuse type-appropriate controls.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/runs/run-input-editor.test.tsx`
- [x] Component check at desktop and narrow widths.

**Dependencies:** T30

**Files likely touched:**
`view/apps/web/src/features/runs/run-input-fields.tsx`,
`view/apps/web/src/features/runs/run-input-editor.tsx`,
`view/apps/web/src/features/runs/run-input-editor.test.tsx`,
`view/packages/i18n/src/catalogs.ts`

**Estimated scope:** Medium (4 files)

## T32: Preserve structured and Raw input parity

**Description:** Integrate the compact rows with validation, submission, and
the Raw JSON mode so both editing paths remain lossless and produce the same
LangGraph payload.

**Acceptance criteria:**

- [x] View Raw and View Fields switch modes without losing valid edits.
- [x] Invalid field JSON and invalid complete payloads show localized,
      field-relevant errors and cannot submit.
- [x] Required fields, optional field presence, messages, defaults, and nested
      objects submit exactly once in the expected payload.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/runs/run-input-editor.test.tsx apps/web/src/features/runs/run-composer.test.tsx`
- [x] `pnpm --filter @langgraph-view/web typecheck`

**Dependencies:** T31

**Files likely touched:**
`view/apps/web/src/features/runs/run-input-editor.tsx`,
`view/apps/web/src/features/runs/run-input-editor.test.tsx`,
`view/apps/web/src/features/runs/run-composer.test.tsx`,
`view/packages/i18n/src/catalogs.ts`

**Estimated scope:** Medium (4 files)

## Checkpoint H1: Compact State input

- [x] Field order, icons, labels, status badges, and expansion match the
      approved reference.
- [x] Structured and Raw payloads pass the same schema validation.
- [x] Existing message submission remains green.

## T33: Verify the real schema-driven input journey

**Description:** Exercise the compact input against representative fixtures and
the running LangGraph CLI service, then close visual and regression gaps.

**Acceptance criteria:**

- [x] The real `course-workflow` fields render from its schema with correct
      types and Optional/Required labels.
- [x] Chromium can expand, edit, submit, switch Raw mode, and recover from an
      invalid value without overlap or console errors.
- [x] English and Simplified Chinese layouts remain readable at desktop and
      narrow widths.

**Verification:**

- [x] `pnpm test:e2e`
- [x] `pnpm format:check && pnpm lint && pnpm typecheck && pnpm vitest run --maxWorkers=1 && pnpm build`
- [x] `pnpm verify:cli`

**Dependencies:** T32

**Files likely touched:**
`view/tests/e2e/debugger.spec.ts`,
`view/tests/fixtures/server.ts`,
`view/apps/web/src/features/runs/run-input-editor.test.tsx`

**Estimated scope:** Small (3 files)

## Checkpoint H2: State input complete

- [x] T30-T33 acceptance criteria have automated or browser evidence.
- [x] No layout overlap, value loss, or schema-validation regression remains.
- [x] All quality gates pass and `cli/` is unchanged.
- [ ] Project owner approves the implementation.

## T34: Replace review modeling with generic interrupts

- [x] Derive pending interrupt IDs, node names, checkpoint, and state from
      `ThreadState`.
- [x] Remove approval/edit/reject/respond normalization and legacy review
      exports.
- [x] Preserve active thread restoration without review-specific persistence.

## T35: Build the interrupt state and resume panel

- [x] Render current state as an expandable JSON tree.
- [x] Render one opaque JSON editor per interrupt with its interrupt ID.
- [x] Validate JSON locally and keep user edits stable across rerenders.
- [x] Provide localized Resume, loading, and error states.

## T36: Proxy generic resume streams

- [x] Add the interrupt resume stream endpoint.
- [x] Validate the current checkpoint and bound incoming JSON.
- [x] Send a direct resume value for one interrupt and an ID-to-value map for
      simultaneous interrupts.
- [x] Remove the legacy pending-review and review-response endpoints.

## T37: Verify generic interrupt handling

- [x] Unit and integration tests cover generic values, invalid input,
      simultaneous interrupts, stale checkpoints, and query invalidation.
- [x] Chromium covers resume, refresh restoration, state trees, and
      Simplified Chinese.
- [x] Full formatting, lint, typecheck, unit, build, and CLI-isolation gates
      pass.

## T38: Recover from delayed interrupt checkpoint persistence

- [x] Reproduce a stream/state race where the first post-interrupt State is
      stale and no Resume panel appears.
- [x] Refresh State only while the debugger is interrupted and no pending
      interrupt has been observed.
- [x] Run the complete browser and repository verification gates.

## T39: Bound the desktop workspace to the viewport

**Description:** Define a shrinkable page/workspace height chain so the
two-column desktop workspace fits below the application header and each column
handles its own overflow.

**Acceptance criteria:**

- [x] The application shell is no taller than the dynamic viewport at desktop
      widths.
- [x] Increasing Thread detail content does not change the left column height.
- [x] The graph/input column and Thread panel can scroll independently.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/app/app-shell.test.tsx`
- [x] Manual Chromium check at a bounded desktop viewport.

**Dependencies:** None

**Files likely touched:**
`view/apps/web/src/app/app-shell.tsx`,
`view/apps/web/src/features/workspace/graph-workspace.tsx`,
`view/apps/web/src/app/app-shell.test.tsx`

**Estimated scope:** Small (3 files)

## T40: Keep run submission at the bottom

**Description:** Give the run composer a shrinkable scrolling input body and a
non-shrinking footer so run/debug actions remain visible at the bottom of the
left column regardless of schema length.

**Acceptance criteria:**

- [x] Long schema fields scroll without moving the submission/actions footer
      below the viewport.
- [x] The footer occupies layout space and never overlays the final field.
- [x] Loading, schema-error, running, and debug-control states preserve the
      same bottom-aligned behavior.

**Verification:**

- [x] RED then GREEN:
      `pnpm vitest run apps/web/src/features/runs/run-composer.test.tsx`
- [x] Manual Chromium check with the `course-workflow` schema.

**Dependencies:** T39

**Files likely touched:**
`view/apps/web/src/features/runs/run-composer.tsx`,
`view/apps/web/src/features/runs/run-composer.test.tsx`

**Estimated scope:** Small (2 files)

## T41: Verify viewport and responsive layout

**Description:** Add a browser regression journey covering long input and
Thread content, independent scrolling, and persistent access to submit actions
at desktop and narrow widths.

**Acceptance criteria:**

- [x] Desktop assertions prove the left column height is bounded by the
      viewport and unaffected by Thread content.
- [x] Submit/actions remain visible while the input list scrolls to its end.
- [x] Narrow layouts remain fully reachable without clipped content or
      overlapping controls.

**Verification:**

- [ ] `pnpm test:e2e`
- [ ] `pnpm --filter @langgraph-view/web typecheck`
- [x] `pnpm verify:cli`

**Dependencies:** T40

**Files likely touched:**
`view/tests/e2e/debugger.spec.ts`,
`view/apps/web/src/app/app-shell.test.tsx`,
`view/apps/web/src/features/runs/run-composer.test.tsx`

**Estimated scope:** Small (3 files)

## Checkpoint I: Viewport-bounded workspace

- [x] Long left and right content scroll independently.
- [x] Submit/actions stay at the bottom of the left column.
- [x] Desktop and narrow layouts pass automated and manual checks.
- [x] Project owner approves implementation.
