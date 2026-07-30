# Tasks: Checkpoint Resume (Continue / Step)

- [x] T-CR1: RunService.fromCheckpoint + CheckpointResumeInput
  - Acceptance: `fromCheckpoint` posts `/threads/{tid}/runs/stream` with `assistant_id`, `checkpoint:{checkpoint_id}`, NO `command`, `stream_mode` via `streamModeFor`, `interrupt_after:['*']` for step, forwarded `interrupt_before`/`interrupt_after` for continue; validates input; CONNECTION_NOT_FOUND / UPSTREAM_UNREACHABLE paths covered.
  - Verify: `pnpm vitest run apps/server/src/runs/run-service.test.ts`.
  - Files: `apps/server/src/runs/run-service.ts`, `.test.ts`.

- [x] T-CR2: checkpoint-runs/stream route
  - Acceptance: `POST /api/connections/:connectionId/checkpoint-runs/stream` relays the stream (x-thread-id) on success; 404 / 422 / 502 on errors.
  - Verify: `pnpm vitest run apps/server/src/app.test.ts`.
  - Files: `apps/server/src/app.ts`, `.test.ts`.

- [x] T-CR3: CheckpointResumeController + panel
  - Acceptance: Continue posts `{assistantId, threadId, checkpointId, step:false, interruptBefore, interruptAfter}` (before minus nextNodeIds); Step posts `{..., step:true}`; consumes SSE via `createRunEventMapper(threadId, cursor)`; emits terminal run.interrupted/completed/failed; aborts on unmount; invalidates thread-state on success; error display.
  - Verify: `pnpm vitest run apps/web/src/features/runs/checkpoint-resume-controller.test.tsx`.
  - Files: new `checkpoint-resume-controller.tsx`, `checkpoint-resume-panel.tsx`, `.test.tsx`.

- [x] T-CR4: app-shell wiring
  - Acceptance: when `status==='interrupted' && pendingInterrupts.length===0 && threadState.checkpoint.checkpointId && resume.supported`, render CheckpointResumeController in the interruptPanel slot (else InterruptController for value interrupts); pass connectionId, assistantId, threadId, checkpointId, nextNodeIds, breakpoints, cursor, onEvent.
  - Verify: `pnpm vitest run apps/web/src/app/app-shell.test.tsx`.
  - Files: `apps/web/src/app/app-shell.tsx`, `.test.tsx`.

- [x] T-CR5: i18n keys
  - Acceptance: en + zh-CN keys for resume title, continue, step, resuming, error codes, hint; catalog test passes.
  - Verify: `pnpm --filter @langgraph-view/i18n test`.
  - Files: `packages/i18n/src/catalogs.ts`.

- [x] T-CR6: Full gate + e2e
  - Acceptance: `pnpm test`, `pnpm typecheck`, `pnpm lint`, `pnpm format:check`, `pnpm build` pass; cli/ untouched; live continue/step verified against 127.0.0.1:2024.
  - Verify: gate commands + manual e2e.
  - Files: `view/docs/manual-breakpoints-spec.md` (un-deprecate resume section), `tasks/checkpoint-resume-todo.md`.

## Result

All tasks complete. Full gate green: `pnpm test` (239), `pnpm typecheck`,
`pnpm lint`, `pnpm format:check`, `pnpm build`. End-to-end verified against
`127.0.0.1:2024` (weather_agent): break-after `agent` pauses (`next=[tools]`);
Step (`interrupt_after:<nextNodeIds>`) advances one node and pauses
(`next=[agent]`).

Key finding: the `interrupt_after:['*']` wildcard does NOT pause on checkpoint
resume on this server (run runs to completion), so Step uses the concrete
`nextNodeIds` as `interrupt_after`. Specific node names pause correctly. The
resume path sends no `command` (avoids the `UnboundLocalError` crash) and uses
`stream_mode:['updates']` when checkpoint interrupts are active.
