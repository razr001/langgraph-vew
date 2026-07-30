# Plan: Manual Node Breakpoints

Implements `view/docs/manual-breakpoints-spec.md`. All changes under `view/`;
`cli/` untouched.

## Components & order

1. **Breakpoint model + persistence** (`packages`-level pure helper + workspace
   store). Foundation: defines the `BreakpointKind` union and the
   `toInterruptLists` derivation, plus `graphBreakpoints` storage.
2. **Run service forwarding** (`run-service.ts`). `RunInput`/`CheckpointRunInput`
   accept `interruptBefore`/`interruptAfter`; `start()` and `fromCheckpoint()`
   forward them.
3. **Workspace route** (`app.ts`). `PUT /api/workspace/breakpoints/:graphId`.
4. **i18n strings** (`catalogs.ts`). en + zh-CN.
5. **Node toggle UI** (`langgraph-node.tsx`, `graph-canvas.tsx`). Badge + popover.
6. **Workspace wiring** (`graph-workspace.tsx`). Read/persist breakpoints,
   invalidate `['workspace']` on toggle.
7. **Run composer** (`run-composer.tsx`). Send breakpoints on start + resume.
8. **Verify** pause detection + run the gate.

## Risks

- LangGraph breakpoint pause signaling: verify; fallback = post-stream
  thread-state check in the consume loops.
- `command: { resume: null }` on a value-less breakpoint pause: verify it
  continues cleanly.

## Verification checkpoints

- After server tasks: `pnpm --filter @langgraph-view/server test` + typecheck.
- After web tasks: `pnpm --filter @langgraph-view/web test` + typecheck.
- Final: `pnpm verify:cli`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`.
