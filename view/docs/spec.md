# Spec: langgraph-view

## Status

Approved by the project owner on 2026-07-29. Changes to scope or architecture
must update this document before implementation.

## Objective

`langgraph-view` is a production-grade, bilingual web platform for visually
debugging LangGraph applications. It provides a LangSmith Studio-like workflow
while remaining an independent project that connects to LangGraph API servers
started by LangGraph CLI.

Primary users are developers building and debugging local or remotely hosted
LangGraph applications.

### Core user journeys

1. Enter the address of a server started with `langgraph dev`, `langgraph up`,
   or a compatible remote LangGraph API endpoint, then press Enter to connect.
2. Discover projects and graphs, then inspect a graph as an interactive
   node-and-edge canvas.
3. Create or select a thread, provide structured input, and stream a run.
4. Inspect node inputs, outputs, state changes, events, timing, errors, and
   checkpoint history.
5. Pause at supported interrupt points, step between graph execution boundaries,
   edit checkpoint state, resume execution, or fork from an earlier checkpoint.
6. Switch the complete interface between English and Simplified Chinese.

### Studio workspace interaction

- The primary desktop workspace uses a persistent split view: the graph and its
  input composer occupy the main column, while execution inspection remains in
  the right column. The input composer sits directly below the graph and does
  not require opening a modal.
- The composer derives editable fields from the graph input and state schemas.
  Input-schema definitions take precedence when the same field exists in both;
  state-only fields remain editable so a run can be initialized with graph
  state.
- A `messages` field renders as a role-aware message editor. Other primitive
  fields use typed controls, while object and array fields use validated JSON.
  A raw JSON mode remains available for schemas that cannot be represented by
  the structured editor.
- Submitting the composer starts or continues the current thread through the
  existing streamed-run flow. Loading, schema errors, invalid input, running,
  and cancellation states remain visible.
- On narrow screens, the graph, input composer, and inspector stack vertically
  without hiding any run controls.

### Scope

The first production release includes:

- One active address-driven server workspace with projects, graphs, threads,
  and runs. Server addresses are navigation state, not saved connection records.
- Graph visualization with search, zoom, minimap, selection, and execution
  status overlays.
- Schema-aware JSON input and state editors.
- Streaming events with reconnect, cancellation, and explicit error states.
- Node-boundary breakpoints, stepping, interrupt/resume, checkpoint inspection,
  state editing, replay, and time-travel forks where supported by the server.
- Run timeline, logs, metadata, latency, token/usage data when available, and
  side-by-side state diffs.
- Local-first operation plus a deployable shared-service mode.
- Responsive, bilingual UI.

Out of scope for the first release:

- Debugging inside arbitrary Python or JavaScript function source lines.
- Reimplementing the LangGraph runtime or checkpoint store.
- LangSmith cloud accounts, billing, datasets, evaluations, or tracing backend.
- Full shared-mode authentication, RBAC, and real-time team collaboration.

## Compatibility Contract

- `cli/` is read-only reference source. No implementation, test, formatting, or
  generated-file change may touch it.
- All product code, tests, configuration, and product documentation live under
  `view/`.
- LangGraph servers remain the source of truth for assistants/graphs, threads,
  runs, checkpoints, and execution state.
- Integration is isolated behind a typed adapter so API-version differences do
  not leak into UI components.
- A connection capability handshake must detect supported endpoints and disable
  unsupported debugging actions with an explanation.
- The address bar may target local development, Docker-hosted, or remote
  LangGraph API servers. The BFF creates an opaque server-side connection handle
  after each successful navigation. Only that active handle is retained in
  process memory; a later successful navigation invalidates the previous handle.
  API keys and other secrets are configured server-side and must never be
  exposed to browser persistence, URLs, logs, or workspace files.

### Initial reference baseline

The first verified reference deployment is the local LangGraph CLI server at
`http://127.0.0.1:2024`. On 2026-07-29 its official runtime endpoints reported:

- OpenAPI `3.1.0`, API title `LangSmith Deployment`, schema version `0.1.0`.
- Server version `0.11.2` and LangGraph Python version `1.2.9`.
- Assistant graph and schema discovery.
- Thread creation, state, state-at-checkpoint, history, copying, and run lists.
- Stateful/stateless run creation, SSE streaming, joining, and cancellation.
- Protocol v2 thread commands and resumable event streams.

This is a compatibility baseline, not a hard-coded version requirement. The
adapter must derive support from `/info`, the OpenAPI contract, and safe
capability probes. See `docs/api-reference.md`.

## Architecture and Tech Stack

Use a TypeScript workspace with clear frontend, server, and shared package
boundaries:

- React and Vite for the browser application.
- Tailwind CSS and shadcn/ui for design tokens and reusable UI primitives.
- `@xyflow/react` for graph rendering and interaction.
- TanStack Query for server-state caching and request lifecycle management.
- Zustand for ephemeral workspace and debugger UI state.
- React Hook Form and Zod for schema-driven forms and validation.
- i18next with typed English and Simplified Chinese message catalogs.
- Fastify for the BFF, connection proxy, secret isolation, and stream relay.
- Server-Sent Events by default; WebSocket only where a server capability
  requires bidirectional transport.
- OpenTelemetry-compatible logs, metrics, and traces.
- Vitest, React Testing Library, MSW, and Playwright for verification.

The browser must communicate with LangGraph servers through the BFF. The BFF
owns credentials, normalizes API versions, enforces outbound connection policy,
and relays streams. Workspace metadata uses a storage interface: file/SQLite
for local mode, with a future shared-service database adapter. It persists only
graph layouts and interface preferences; connection and runtime data remain
session-scoped and are not duplicated as an authoritative store.

## Commands

Commands run from `view/`:

```bash
pnpm install --frozen-lockfile
pnpm dev
pnpm build
pnpm lint
pnpm typecheck
pnpm test -- --coverage
pnpm test:integration
pnpm test:e2e
pnpm format:check
pnpm verify
```

`pnpm dev` starts the browser and BFF together. `pnpm verify` runs formatting,
lint, type checking, unit/integration tests, and a production build. Browser E2E
tests run separately when they require a LangGraph fixture server.

## Project Structure

```text
view/
  apps/
    web/                  # React application
    server/               # Fastify BFF and stream relay
  packages/
    langgraph-client/     # Versioned API adapter and capability model
    debugger-core/        # Framework-agnostic execution/debug state machine
    ui/                   # shadcn/ui components and design tokens
    i18n/                 # Typed en and zh-CN catalogs
    config/               # Shared TypeScript, lint, and test configuration
  tests/
    integration/          # Cross-package and API-contract tests
    e2e/                  # Playwright user journeys
    fixtures/             # Sanitized LangGraph responses and test graphs
  docs/
    spec.md               # This living specification
    architecture/         # ADRs and protocol documentation
```

Feature code in `apps/web` is organized by domain (`connections`, `graphs`,
`threads`, `runs`, `debugger`) rather than by generic file type.

## Code Style

- TypeScript strict mode is mandatory; avoid `any`.
- Two-space indentation, semicolons, single quotes, and trailing commas.
- React components and types use `PascalCase`; functions and variables use
  `camelCase`; files use `kebab-case`.
- Prefer named exports. Keep network DTOs inside `langgraph-client`.
- Model debugger transitions as explicit typed events, not scattered booleans.
- User-facing text must use translation keys.

```ts
type DebuggerEvent =
  | { type: 'run.started'; runId: string }
  | { type: 'checkpoint.reached'; checkpointId: string; nodeId: string }
  | { type: 'run.failed'; message: string };

export function reduceDebuggerState(
  state: DebuggerState,
  event: DebuggerEvent,
): DebuggerState {
  return debuggerTransitions[event.type](state, event);
}
```

## Testing Strategy

- Unit tests sit beside source as `*.test.ts` or `*.test.tsx`.
- Contract tests validate normalized adapters against sanitized responses from
  supported LangGraph API variants.
- Integration tests verify the BFF, capability handshake, stream relay,
  reconnection, cancellation, and credential redaction.
- Playwright covers address navigation, graph loading, run streaming,
  checkpoint inspection, state editing, stepping, replay/fork, failure
  recovery, server switching, and language switching.
- Changed core packages require at least 90% line and branch coverage. Generated
  shadcn/ui code and type-only modules may be excluded explicitly.
- No network-dependent test may rely on a developer's personal LangSmith or
  LangGraph credentials.

## Non-Functional Requirements

- Initial application shell loads within 2.5 seconds on a representative
  mid-range laptop; graph interaction remains responsive at 1,000 nodes.
- Streams reconnect with bounded exponential backoff and never duplicate
  already-applied events.
- Large payload views virtualize content and do not block the main thread.
- All errors expose a recoverable user action and a stable diagnostic code.
- Secrets are encrypted at rest when persisted server-side, redacted from
  telemetry, and never returned to the browser after creation.
- Remote target URLs are validated against SSRF protections and configurable
  allowlists.
- Supported browsers are the latest two major versions of Chrome, Edge,
  Firefox, and Safari.
- English and Chinese catalogs must have matching keys; CI fails on missing or
  untranslated required messages.

## Boundaries

### Always

- Keep all implementation changes within `view/`.
- Validate external data at the BFF and adapter boundaries.
- Detect capabilities before enabling debugging controls.
- Preserve checkpoint history and require confirmation before state mutation.
- Run relevant tests, lint, and type checks for every task.
- Update this specification before changing agreed behavior.

### Ask first

- Add a production dependency or change the selected framework.
- Change persistence format, authentication strategy, or public API.
- Introduce telemetry that leaves the user's environment.
- Change supported LangGraph API versions or browser targets.
- Add any file outside `view/`, except an explicitly approved root document.

### Never

- Modify any file under `cli/`.
- Store secrets in browser storage, source control, fixtures, or logs.
- Silently fall back when a server lacks a debugging capability.
- Delete or rewrite remote threads/checkpoints without explicit confirmation.
- Disable tests or weaken validation to make a build pass.

## Human-in-the-loop Reviews / 人工审核

Dynamic reviews are reconstructed from the authoritative active thread state,
not only from transient stream events. Standard LangGraph Agent Inbox payloads
render structured action decisions; arbitrary `interrupt()` values render a
JSON response editor. The BFF validates the active checkpoint, interrupt IDs,
allowed decisions, action counts, nesting depth, and payload size before
forwarding `Command(resume=...)`.

Multiple pending interrupts are resumed as an interrupt-ID map. A single
interrupt uses its direct response value. Refreshing the same server restores
the one active thread; changing server or graph clears local review drafts.
Static pause, continue, and step controls remain debugger operations and do not
represent human approval.

人工审核以服务端线程状态为准，可处理标准工具审核、任意 JSON 响应、多个操作、并行
中断及链式中断。刷新同一服务时恢复当前线程；切换服务或图时清除本地审核草稿。当前
范围是单一活动会话，不提供 RBAC、组织级审批队列、审核人分配或跨用户工作流。

## Success Criteria

The release is accepted when:

1. A user can connect to a representative `langgraph dev` server and executable
   Python/JavaScript protocol fixtures and see capability-specific feedback.
2. The UI renders graph topology and live execution state for provided Python
   and JavaScript LangGraph fixtures.
3. A user can create a thread, stream a run, cancel it, inspect every emitted
   step, and recover from a dropped connection without duplicated events.
4. Supported graphs allow pause/interrupt, node-boundary stepping, checkpoint
   state editing, resume, replay, and fork from history.
5. Unsupported operations are disabled with a localized reason.
6. English and Simplified Chinese journeys provide equivalent functionality.
7. Credential redaction, SSRF defenses, schema validation, and destructive
   action confirmations pass automated security tests.
8. Unit, contract, integration, and E2E suites pass; core
   coverage meets the stated threshold.
9. `pnpm verify` and the production build succeed from a clean checkout.
10. A repository check confirms that implementation work made no changes under
    `cli/`.

## Open Questions

- Additional LangGraph API/CLI versions included beyond the verified local
  `0.11.2` / LangGraph Python `1.2.9` baseline.
- Packaging target for the shared-service deployment (container only or
  additional platform templates).
- Authentication and RBAC design for the post-v1 shared-service milestone.
- Whether graph layout positions should remain local preferences or be
  shareable workspace metadata.
