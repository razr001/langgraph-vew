# Tasks: Manual Node Breakpoints

- [x] T-BP1: Breakpoint model + toInterruptLists helper + tests
  - Acceptance: `BreakpointKind` union + `toInterruptLists` derive before/after arrays; unit tests cover all kinds + empty.
  - Verify: `pnpm vitest run packages/debugger-core` (or a shared util location).
  - Files: new `apps/web/src/features/graphs/breakpoint-model.ts` (+test).
- [x] T-BP2: Workspace store graphBreakpoints field + setGraphBreakpoints
  - Acceptance: schema round-trips `graphBreakpoints`; default `{}` migrates; invalid rejected; `setGraphBreakpoints` persists.
  - Verify: `pnpm vitest run apps/server/src/storage/workspace-store.test.ts`.
  - Files: `apps/server/src/storage/workspace-store.ts`, `.test.ts`.
- [x] T-BP3: Run service forwards interrupt_before/after
  - Acceptance: start() includes arrays only when non-empty/deduped; resume forwards; step keeps `'*'`; replay unchanged; validation rejects bad input.
  - Verify: `pnpm vitest run apps/server/src/runs/run-service.test.ts`.
  - Files: `apps/server/src/runs/run-service.ts`, `.test.ts`.
- [x] T-BP4: PUT /api/workspace/breakpoints/:graphId route
  - Acceptance: persists + returns map; 422 on invalid body.
  - Verify: `pnpm vitest run apps/server/src/app.test.ts`.
  - Files: `apps/server/src/app.ts`, `.test.ts`.
- [x] T-BP5: i18n breakpoint strings (en + zh-CN)
  - Acceptance: new keys present in both catalogs; catalog test passes.
  - Verify: `pnpm --filter @langgraph-view/i18n test`.
  - Files: `packages/i18n/src/catalogs.ts`.
- [x] T-BP6: Node breakpoint toggle UI
  - Acceptance: badge reflects kind; popover toggles before/after/clear; calls onToggleBreakpoint; disabled when capability missing.
  - Verify: `pnpm vitest run apps/web/src/features/graphs`.
  - Files: `langgraph-node.tsx`, `graph-canvas.tsx`, (+tests).
- [x] T-BP7: Workspace wiring (read/persist/invalidate)
  - Acceptance: graph-workspace reads graphBreakpoints[assistantId], toggles PUT + invalidate, passes to canvas.
  - Verify: `pnpm vitest run apps/web/src/features/workspace`.
  - Files: `graph-workspace.tsx`.
- [x] T-BP8: Run composer sends breakpoints on start + resume
  - Acceptance: runs/stream + checkpoint-runs/stream bodies include arrays; resume re-applies.
  - Verify: `pnpm vitest run apps/web/src/features/runs/run-composer.test.tsx`.
  - Files: `run-composer.tsx`, `.test.tsx`.
- [x] T-BP9: Verify pause detection + full gate
  - Acceptance: confirm interrupted status on breakpoint pause; gate passes.
  - Verify: end-to-end through BFF against live LangGraph server (start pauses,
    Continue re-pauses at next breakpoint, Step advances one node) + gate commands.
  - Result: end-to-end verified. See T-BP10 for the three server-interaction
    fixes required to make pauses actually work.
- [x] T-BP10: Fix server-interaction issues blocking checkpoint pauses
  - Finding 1: `events` stream mode makes the server ignore
    `interrupt_before`/`interrupt_after`. Fix: `run-service.streamModeFor()`
    streams `['updates']` when checkpoint interrupts are active, else
    `['events', 'updates']`.
  - Finding 2: checkpoint pauses emit `{"__interrupt__":[]}` (empty array);
    mapper missed them. Fix: `run-stream` emits `run.interrupted` whenever the
    `__interrupt__` key is present as an array.
  - Finding 3: `command: { resume: null }` crashes the server (UnboundLocalError)
    on checkpoint resumes. Fix: `fromCheckpoint` no longer sends a `command` for
    step/resume/replay; value-based resumes still use `interrupt-service`.
  - Finding 4: with `updates`-only streaming the paused node is unknown to
    `debuggerState.nodes`. Fix: `app-shell` derives node states from thread state
    (`nextNodeIds`) when interrupted with no pending value-interrupts;
    `deriveThreadNodeStates` gained a `paused` flag.
  - Limitation: `interrupt_before` re-triggers on resume when the breakpoint node
    is immediately next (no "skip once" in LangGraph). `interrupt_after` is the
    recommended stepping mode.
  - Verify: `pnpm test` (235), `pnpm typecheck`, `pnpm lint`, `pnpm format:check`,
    `pnpm build` all pass; cli/ untouched.
  - Files: `apps/server/src/runs/run-service.ts` (+test),
    `apps/web/src/features/runs/run-stream.ts` (+test),
    `apps/web/src/features/graphs/graph-node-state.ts` (+test),
    `apps/web/src/app/app-shell.tsx`.
