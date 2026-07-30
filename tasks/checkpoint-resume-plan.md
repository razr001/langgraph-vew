# Plan: Checkpoint Resume (Continue / Step to Next Node)

Implements the user request: on the 交互 (Interact) page, after a breakpoint
pauses the run, let the user continue to the next node. Adds a breakpoint
resume control with **Continue** (resume to next breakpoint / completion) and
**Step** (advance exactly one node, then pause). All changes under `view/`;
`cli/` remains read-only.

## Background & current state

Manual node breakpoints (break-before / break-after) are implemented and
verified end-to-end: breakpoints are forwarded as `interrupt_before` /
`interrupt_after` on run **start**, checkpoint pauses are detected (empty
`__interrupt__` array in `updates`), and the paused node is highlighted from
thread state. The checkpoint resume / step / replay BFF path
(`RunService.fromCheckpoint`, the
`POST /api/connections/:connectionId/checkpoint-runs/stream` route, and the
`DebugToolbar` Continue/Step/Stop UI) was previously removed, so a run paused
at a breakpoint has **no resume affordance** today. This plan restores the
**resume side** (Continue + Step) only; Pause/Stop on a *running* run are out
of scope.

## Assumptions (please confirm)

1. **Scope = Continue + Step** (not Pause/Stop). The request is "断点后继续走
   下一个节点" (after a breakpoint, continue to the next node), i.e. the resume
   side. Pause/Stop operate on a running run and were not requested.
2. **Continue** re-applies the active breakpoints but drops `interrupt_before`
   on the immediately-next node(s) (`threadState.nextNodeIds`) to avoid the
   LangGraph no-progress re-trigger. **Known limitation:** a *before*-breakpoint
   on the immediately-next node cannot be "continued past" (LangGraph has no
   skip-once semantics); Continue skips it this once. Use **Step** to stop
   there, or use an *after*-breakpoint (the recommended stepping mode).
3. **Step** uses `interrupt_after: ['*']` (run one node, pause after). Always
   makes progress and sidesteps the before-re-trigger.
4. Resume posts `POST /threads/{threadId}/runs/stream` with `assistant_id` +
   `checkpoint` + **no `command`** (verified: `command:{resume:null}` crashes
   the server) + `stream_mode:['updates']` when checkpoint interrupts are
   active (verified: `events` mode disables them).
5. The resume control renders in the existing `interruptPanel` slot on the
   Interact tab; it is mutually exclusive with the value-based
   `InterruptController` (value interrupts have `pendingInterrupts.length > 0`,
   checkpoint pauses have `0`).

## Architecture decisions

- **Re-add a dedicated BFF resume endpoint** (`fromCheckpoint` +
  `checkpoint-runs/stream`) rather than overloading `interrupt-service.resume`
  (which requires a real resume value and validates pending interrupts). Mirrors
  the prior, now-removed design with the verified fixes applied.
- **Client computes the adjusted interrupt lists** for Continue (drops
  next-node before-breakpoints); the server stays a thin proxy that forwards
  `interrupt_before` / `interrupt_after` / `interrupt_after:'*'`.
- **Reuse the stream-consume + mapper + reducer pattern** from
  `InterruptController`: `createRunEventMapper(threadId, debuggerCursor)` feeds
  events through `onEvent` -> `handleRunEvent` -> `reduceDebuggerState`. The
  reducer already transitions `interrupted -> running` on the resumed
  `run.started` (metadata) frame.

## Task list

### Phase 1: Server resume path
- T-CR1: `RunService.fromCheckpoint` + `CheckpointResumeInput` (no command,
  streamModeFor, step -> interrupt_after:'*') + tests.
- T-CR2: `POST /api/connections/:connectionId/checkpoint-runs/stream` route +
  tests.

### Checkpoint: Server
- server tests + typecheck green.

### Phase 2: Web resume UI
- T-CR3: `CheckpointResumeController` + `CheckpointResumePanel` (+ test).
- T-CR4: Wire into `app-shell.tsx` (render in interruptPanel slot when
  checkpoint-paused; pass checkpointId, nextNodeIds, breakpoints, cursor).
- T-CR5: i18n keys (en + zh-CN).

### Checkpoint: Web
- web tests + typecheck green; manual continue/step against live server.

### Phase 3: Verify
- T-CR6: Full gate + end-to-end against 127.0.0.1:2024.

## Risks and mitigations

| Risk | Impact | Mitigation |
| --- | --- | --- |
| before-retrigger on Continue | Med | Drop next-node before-breakpoints; document; recommend after-breakpoints for stepping. |
| Stale checkpoint resume | Low | Server rejects stale checkpoint; controller surfaces error code. |
| updates-only stream has no node-lifecycle frames | Low | Node highlighting already derives from thread state for interrupted runs. |

## Open questions
- Continue + Step both, or Step only? (See assumptions 1-2; default = both.)