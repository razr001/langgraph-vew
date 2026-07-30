# Spec: Manual Node Breakpoints

> **Update (2026-07-30).** Checkpoint resume is back. A `CheckpointResumeController`
> on the Interact tab exposes **Continue** (resume to the next breakpoint) and
> **Step** (advance one node) when a run is paused at a breakpoint. The server
> `RunService.fromCheckpoint` method and the
> `POST /api/connections/:connectionId/checkpoint-runs/stream` route are restored,
> with verified fixes: no `command` (`command:{resume:null}` crashed the server on
> checkpoint resumes) and `stream_mode:['updates']` when checkpoint interrupts are
> active (`events` mode disables them). Still removed: the old `DebugToolbar`
> Pause/Stop on a *running* run and `replay`. Per-node breakpoint toggles, pause
> detection, and paused-node highlighting remain in effect; value-based
> `interrupt()` resume via `InterruptController` is unchanged.

## Objective

Give users the ability to set a **breakpoint before or after any graph node**
so a streamed run pauses at that node for debugging — inspecting state, then
resuming. This mirrors a debugger's "break here" affordance and complements the
existing single-step (`interrupt_after: '*'`) and `interrupt()`-value resume
flows.

**User stories**

- As a developer, I can toggle a "break before" or "break after" marker on any
  node in the graph canvas.
- When I start a run, execution pauses at the first configured breakpoint and
  the debugger shows an `interrupted` status with the paused node highlighted.
- **[Deprecated]** I can inspect state at the pause, then press **Continue** to resume; the
  remaining breakpoints stay active so the run pauses again at the next one.
- Breakpoints persist across page reloads (per graph) and are clearly visualized
  on the canvas.
- Breakpoints never crash the run on servers that lack interrupt/resume
  capability — the control is hidden or disabled.

## Tech Stack

No new dependencies. Reuses the existing pnpm workspace: `apps/server`
(Fastify BFF), `apps/web` (React + ReactFlow + TanStack Query), `packages/i18n`,
and the LangGraph run-stream API (`interrupt_before` / `interrupt_after` body
params).

## Commands

Run from `view/`:

```
pnpm test                       # unit tests (vitest)
pnpm --filter @langgraph-view/server test
pnpm --filter @langgraph-view/web test
pnpm typecheck                  # turbo typecheck
pnpm lint                       # eslint --max-warnings 0
pnpm format:check               # prettier --check .
pnpm verify                     # full gate (cli-readonly + format + lint + typecheck + coverage + build)
```

Focused: `pnpm vitest run apps/server/src/runs/run-service.test.ts`

## Project Structure

Changes stay entirely under `view/`; `../cli/` remains read-only.

```
apps/server/src/runs/run-service.ts          add interrupt_before/after to RunInput + body
apps/server/src/runs/run-service.test.ts     cover breakpoint forwarding + validation
apps/server/src/storage/workspace-store.ts   graphBreakpoints field + setGraphBreakpoints
apps/server/src/storage/workspace-store.test.ts
apps/server/src/app.ts                       PUT /api/workspace/breakpoints/:graphId route
apps/server/src/app.test.ts                  route + 404/422 paths
apps/web/src/features/graphs/langgraph-node.tsx   breakpoint badge + toggle control
apps/web/src/features/graphs/graph-canvas.tsx     pass breakpoint data + onToggleBreakpoint
apps/web/src/features/graphs/graph-layout.ts       optional: breakpoint className helper
apps/web/src/features/workspace/graph-workspace.tsx  read/persist breakpoints, wire toggle
apps/web/src/features/runs/run-composer.tsx        send breakpoints on start (+ resume(Continue) — [deprecated, removed])
apps/web/src/features/runs/run-composer.test.tsx
packages/i18n/src/catalogs.ts                en + zh-CN strings for breakpoint UI
```

## Code Style

Follows `view/AGENTS.md`: named exports, strict TypeScript, two-space indent,
single quotes, semicolons, trailing commas. Files under ~300 lines. React
components stay declarative — network/state logic in hooks or domain modules.
No hard-coded UI strings (use `i18n`).

```ts
// Breakpoint kind is a small closed union, persisted per graph.
export type BreakpointKind = 'before' | 'after' | 'both';

// Derived into the two arrays LangGraph expects.
export function toInterruptLists(
  breakpoints: Readonly<Record<string, BreakpointKind>>,
): { readonly interruptBefore: readonly string[]; readonly interruptAfter: readonly string[] } {
  const interruptBefore: string[] = [];
  const interruptAfter: string[] = [];
  for (const [nodeId, kind] of Object.entries(breakpoints)) {
    if (kind === 'before' || kind === 'both') interruptBefore.push(nodeId);
    if (kind === 'after' || kind === 'both') interruptAfter.push(nodeId);
  }
  return { interruptBefore, interruptAfter };
}
```

## Testing Strategy

- **Server unit (vitest):** `run-service` forwards `interrupt_before` /
  `interrupt_after` only when non-empty, deduplicates, and rejects oversized /
  malformed arrays. _[deprecated/removed]_ `fromCheckpoint('resume')` re-applies breakpoints;
  `fromCheckpoint('step')` keeps `interrupt_after: '*'` and ignores breakpoints.
  `workspace-store` round-trips `graphBreakpoints` and rejects bad shapes.
- **Server route (app.test):** `PUT /api/workspace/breakpoints/:graphId`
  persists and returns the map; invalid body → 422.
- **Web unit (vitest+jsdom):** `langgraph-node` renders the correct badge for
  each kind and calls `onToggleBreakpoint`. `run-composer` includes breakpoints
  in the `runs/stream` and `checkpoint-runs/stream` POST bodies.
- **Mapper:** confirm a breakpoint pause (updates with `__interrupt__` carrying
  `when`) still maps to `run.interrupted` (existing behavior — regression guard).
- No Playwright journey required for v1, but a manual Chromium check is noted in
  the success criteria.

## Boundaries

- **Always:** validate breakpoint node IDs server-side (non-empty, length- and
  count-bounded, deduplicated); keep `cli/` untouched; gate the UI behind the
  `interrupt` + `resume` capabilities; run focused tests + typecheck for touched
  packages.
- **Ask first:** changing the workspace on-disk schema version; adding runtime
  dependencies.
- **Never:** commit secrets; bypass the BFF (browser must never call upstream
  directly); silently emulate breakpoints on a server that lacks interrupt
  support.

## Success Criteria

1. A user can toggle before/after breakpoints on any non-terminal node in the
   canvas; the marker is visually distinct and persists after reload.
2. Starting a run with at least one breakpoint causes the debugger to enter
   `interrupted` status, paused at the breakpoint node (highlighted).
3. Pressing **Continue** resumes and re-applies breakpoints, pausing again at the
   next breakpoint; a run with no breakpoints behaves exactly as today.
4. The `runs/stream` and `checkpoint-runs/stream` request bodies contain
   `interrupt_before` / `interrupt_after` arrays only when breakpoints exist.
5. Breakpoints are stored per graph in the workspace and survive a full reload.
6. On a server without interrupt/resume capability, breakpoint controls are
   disabled/hidden and runs start without breakpoint params.
7. `pnpm verify:cli` (cli untouched), `pnpm typecheck`, `pnpm lint`,
   `pnpm format:check`, and touched-package unit tests all pass.

## Technical Design

### Breakpoint model

- `BreakpointKind = 'before' | 'after' | 'both'`, stored per graph as
  `Record<nodeId, BreakpointKind>` (absent key = no breakpoint).
- Derived into `interrupt_before: string[]` and `interrupt_after: string[]` for
  the LangGraph run-stream body (specific node arrays, not the `'*'` wildcard).

### Persistence (workspace store)

- Add `graphBreakpoints: Record<graphId, Record<nodeId, BreakpointKind>>` to the
  v2 workspace schema with a `.default({})` so existing stores migrate without a
  version bump. Add `setGraphBreakpoints(graphId, map)` mirroring
  `setGraphLayout`.
- New route `PUT /api/workspace/breakpoints/:graphId` (body = the node map);
  returns the stored map. Validate shape; 422 on invalid.

### Server run service

- `RunInput` gains optional `interruptBefore` / `interruptAfter` string arrays
  (zod: `z.array(z.string().trim().min(1).max(256)).max(200).optional()`).
- `start()` includes `interrupt_before` / `interrupt_after` in the upstream body
  **only when non-empty**, after deduplication.
- `CheckpointRunInput` gains the same optional arrays. `fromCheckpoint()`:
  - `resume` action → forward breakpoints (keeps `command: { resume: null }`).
  - `step` action → unchanged (`interrupt_after: '*'`); breakpoints ignored.
  - `replay` action → unchanged (no breakpoint params in v1).

### Pause detection (verified against LangGraph server v0.11.2 / langgraph-py 1.2.9)

**Finding 1 - `events` stream mode disables checkpoint interrupts.** When
`stream_mode` includes `"events"`, the server ignores `interrupt_before` /
`interrupt_after` entirely and the run runs to completion (`next: []`). Only
`"updates"` (and `"debug"`, `"messages"`) respect checkpoint interrupts.
**Fix:** `run-service` streams `['updates']` whenever checkpoint interrupts are
requested (breakpoints on start/resume, or the `step` action's
`interrupt_after: '*'`); otherwise it keeps `['events', 'updates']` for rich
node-lifecycle events. See `streamModeFor()`.

**Finding 2 - checkpoint pauses emit an empty `__interrupt__` array.** A
`interrupt_before`/`interrupt_after` pause surfaces in the `updates` stream as
`{"__interrupt__":[]}` (empty - no resume value, unlike `interrupt()` which
populates it). The original mapper only emitted `run.interrupted` when the
array was non-empty, so checkpoint pauses were missed and the run looked
complete. **Fix:** `run-stream` now emits `run.interrupted` whenever the
`__interrupt__` key is present as an array (empty or not).

**Finding 3 - node highlighting.** With `updates`-only streaming there are no
`events`-mode `node.started`/`node.completed` frames, so `debuggerState.nodes`
does not know the paused node. `app-shell` now derives graph node states from
the thread state (`nextNodeIds`, marked `interrupted`) when the run is
interrupted with no pending value-interrupts, so the paused node is
highlighted. `deriveThreadNodeStates` gained a `paused` flag for this.

**Finding 4 - sparse live runs leave the Interact trace empty.** Because
`updates`-only streaming emits no `node.started`/`node.completed` frames, the
live `runEvents` carry no interaction steps, so `buildInteractionTurns` renders
an empty trace throughout the run (running, paused, completed), not only the
node-highlighting gap from Finding 3. **Fix:** `app-shell` detects "sparse" live
runs via `isLiveRunSparse` (`live-run-trace.ts` - no node-lifecycle events and
either breakpoints active or a paused/terminal status) and, for those runs,
`selectVisibleRunEvents` serves the trace from `historicalEvents` reconstructed
from the polled thread state (`buildHistoricalThreadEvents`) instead of the
empty `runEvents`. The thread-state query polls every 500ms while such a run is
running (`refetchInterval`), so the trace and node highlighting stay in sync as
messages accumulate; `graphNodeStates` also derives from thread state during a
sparse running phase. Events-mode runs (no breakpoints) are unaffected.

### Resume

> **[Deprecated].** The checkpoint resume / step flow in this section (the
> **Continue** button, `runFromCheckpoint('resume')`, `RunService.fromCheckpoint`,
> `command: { resume: null }`) has been removed. Retained for history.

- The existing **Continue** button (`runFromCheckpoint('resume')`) is the primary
  resume path for breakpoint pauses. It forwards the active breakpoints so they
  remain in effect for the rest of the run.
- **Finding - `command: { resume: null }` crashes on checkpoint resumes.**
  Sending `command: { resume: null }` when there is no pending value-based
  `interrupt()` triggers a server `UnboundLocalError`. **Fix:** `fromCheckpoint`
  no longer sends a `command` for `step`/`resume`/`replay` - checkpoint resumes
  continue straight from the checkpoint. Value-based `interrupt()` resumes still
  go through `interrupt-service` with an explicit resume value.
- **Limitation - `interrupt_before` re-triggers on resume.** Resuming with
  `interrupt_before: ['X']` when `X` is the immediately-next node pauses again
  without progress (the checkpoint is positioned right before `X`). This is
  inherent to LangGraph checkpoint interrupts (no "skip once" semantics).
  `interrupt_after` does not have this problem - it runs the node then pauses,
  so it is the recommended mode for stepping. Users can clear a `before`
  breakpoint to proceed past it.
- The **InterruptController** (value-based resume for `interrupt()`) is
  unchanged; breakpoint pauses have no resume value and are resumed via
  **Continue**.

### UI (graph canvas)

- `LangGraphNode` gains a small breakpoint toggle control (a button that opens a
  minimal popover with **Before** / **After** options, plus **Clear**). The node
  shows a colored badge when a breakpoint is active.
- `GraphCanvas` receives the breakpoint map and `onToggleBreakpoint(nodeId,
  kind)`; it injects breakpoint state + classNames into node `data`.
- `GraphWorkspace` reads `graphBreakpoints[assistantId]` from the `['workspace']`
  query and, on toggle, `PUT`s to `/api/workspace/breakpoints/:assistantId` then
  invalidates `['workspace']` so the canvas and `RunComposer` stay in sync.
- Breakpoint controls are disabled when `capabilities.interrupt.supported` is
  false (and `resume` for the resume affordance).

### i18n

- Add `en` + `zh-CN` keys: `breakpoint.title`, `breakpoint.before`,
  `breakpoint.after`, `breakpoint.both`, `breakpoint.clear`,
  `breakpoint.toggle`, `breakpoint.disabled`.

## Checkpoint resume (Continue / Step)

When a run pauses at a breakpoint (`interrupt_before` / `interrupt_after`, i.e.
`status==='interrupted'` with no value-based `interrupt()` pending), the Interact
tab shows a `CheckpointResumeController` (mutually exclusive with the value-based
`InterruptController`) offering two actions:

- **Step** advances exactly one node: it resumes with
  `interrupt_after: <nextNodeIds>` (the thread state's next node(s)) and no
  `interrupt_before`, so the run executes the next node and pauses after it.
- **Continue** resumes to the next breakpoint: it re-applies the active
  breakpoints but drops `interrupt_before` entries on the immediately-next node(s)
  (`nextNodeIds`) to avoid the LangGraph no-progress re-trigger, keeping all other
  breakpoints.

Both post `POST /api/connections/:connectionId/checkpoint-runs/stream`, which the
BFF forwards to `POST /threads/{threadId}/runs/stream` with `assistant_id` +
`checkpoint:{checkpoint_id}` + **no `command`** + `stream_mode` via
`streamModeFor()` + the `interrupt_before` / `interrupt_after` lists. The stream is
consumed with the same mapper/reducer as a normal run (`interrupted -> running` on
the resumed `run.started` frame).

**Verified against a live server (v0.11.2):**

- `interrupt_before` / `interrupt_after` with **specific node names** pause
  correctly on resume; the `interrupt_after: ['*']` **wildcard does NOT pause on
  resume** (the run runs to completion), so Step uses the concrete `nextNodeIds`.
- `command: { resume: null }` crashes the server (`UnboundLocalError`) on
  checkpoint resumes; the resume path sends no `command`.
- `events` stream mode makes the server ignore checkpoint interrupts, so
  `stream_mode: ['updates']` is used whenever checkpoint interrupts are active.

**Known limitation:** an `interrupt_before` breakpoint on the immediately-next node
cannot be "continued past" (LangGraph has no skip-once semantics); Continue drops
it for that resume. Use Step to stop there, or use an `interrupt_after` breakpoint
(the recommended stepping mode).

## Open Questions / Assumptions (resolved)

1. **Pause signaling** - RESOLVED. LangGraph emits `__interrupt__` for
   `interrupt_before`/`interrupt_after`, but as an **empty array** (no `when`,
   no value) and **only when `stream_mode` omits `"events"`**. Both issues are
   handled (see Pause detection above). Verified end-to-end through the BFF
   against a live server.
2. **[Deprecated]** **Resume command for breakpoint pauses** - RESOLVED. _(fromCheckpoint removed.)_ `command: { resume: null }`
   is **not** harmless - it crashes the server on checkpoint resumes. Removed
   from `fromCheckpoint`; checkpoint resumes need no command.
3. **[Deprecated]** **`replay` + breakpoints** - Deferred; _(replay/resume checkpoint path removed.)_ v1 applies breakpoints only to `start`
   and `resume`.
4. **Node eligibility** - Breakpoints can be set on any node shown in the
   topology; `__start__`/`__end__` terminal nodes are excluded from the toggle.
5. **[Deprecated]** **`interrupt_before` resume** - Known limitation: _(resume/stepping UI removed.)_ re-triggers immediately
   when the breakpoint node is next to execute. Use `interrupt_after` for
   stepping, or clear the `before` breakpoint to proceed.
