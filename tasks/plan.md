# Implementation Plan: langgraph-view

## Overview

Build `langgraph-view` as a TypeScript workspace under `view/`, delivering
production-quality behavior through small vertical slices. The first usable
slice connects to a LangGraph server and renders one graph. Subsequent slices
add execution, inspection, checkpoint debugging, operational hardening, and
shared deployment. `cli/` remains read-only.

## Architecture Decisions

- Use a pnpm workspace with separately buildable `web`, `server`,
  `langgraph-client`, `debugger-core`, `ui`, and `i18n` packages.
- Route all LangGraph traffic through Fastify. The browser never receives
  upstream credentials and never calls an upstream server directly.
- Define normalized domain models and a capability handshake before UI work.
  Server-version differences remain inside `langgraph-client`.
- Model run/debug behavior as a deterministic state machine. Persist graph
  runtime state only in LangGraph; persist layout metadata through a
  replaceable local storage adapter. Server addresses are navigation state,
  not user-managed connection records.
- Deliver features vertically: contract + BFF endpoint + UI + tests in each
  slice. Do not build complete horizontal layers in isolation.
- Use semantic graph-boundary stepping. Controls are capability-gated; missing
  upstream support is visible, never emulated silently.
- Start with a fixture adapter and local test server so development and CI do
  not require personal credentials or external services.

## Dependency Graph

```text
T01 workspace
 ├─ T02 quality gates
 ├─ T03 UI/i18n shell
 └─ T04 normalized API contract
      ├─ T05 secure connection slice
      │    └─ T06 graph discovery/canvas
      └─ T07 debugger state machine
           └─ T08 run streaming
                ├─ T09 timeline/inspection
                ├─ T10 cancellation/recovery
                └─ T11 interrupt/step controls
                     ├─ T12 checkpoint history/diff
                     └─ T13 edit/resume/fork
T05 ─ T14 metadata persistence
T06/T09 ─ T15 scale/accessibility
T05/T08/T13 ─ T16 security/observability
T01–T16 ─ T17 E2E/compatibility matrix
T17 ─ T18 packaging/release verification
```

## Delivery Phases

### Phase A: Foundation and first connection

- T01–T03 establish the workspace, quality gates, bilingual shell, Tailwind,
  and shadcn/ui.
- T04–T06 deliver the first vertical flow: connect, negotiate capabilities,
  discover graphs, and render topology.

**Checkpoint A:** clean install, `pnpm verify`, and manual local connection flow.

### Phase B: Run and inspect

- T07–T10 add the deterministic debugger core, streamed execution, timeline,
  inspection panels, cancellation, and reconnect/deduplication.

**Checkpoint B:** a fixture graph can run end-to-end and recover from a dropped
stream without applying events twice.

### Phase C: Checkpoint debugging

- T11–T13 deliver interrupt-aware stepping, history, state diffs, guarded state
  edits, resume, replay, and forks.
- T14 persists safe workspace metadata without making it authoritative for
  runtime state.

**Checkpoint C:** the complete debug journey works against a capability-enabled
fixture and degrades explicitly against a limited server.

### Phase D: Production hardening

- T15–T16 address large graphs/payloads, accessibility, SSRF controls,
  credential protection, stable diagnostics, and OpenTelemetry integration.
- T17 validates representative LangGraph CLI/API variants and all critical
  bilingual E2E journeys.
- T18 provides container packaging, operator documentation, and release gates.

**Checkpoint D:** all specification success criteria and security/performance
budgets pass from a clean checkout; `cli/` is unchanged.

## Verification Strategy

- Every task runs focused tests plus type checking for touched packages.
- Every checkpoint runs `pnpm verify`; checkpoints B onward also run selected
  Playwright journeys.
- Contract fixtures cover both Python and JavaScript graphs and are sanitized.
- A final repository guard hashes or diffs `cli/` to prove it was not modified.
- Core packages must maintain at least 90% line and branch coverage.

## Parallelization

After T04 stabilizes the contracts, T06 UI graph work and T07 debugger-core work
can proceed independently. After T08, T09 and T10 can proceed in parallel.
After T13, accessibility/performance work and security/observability work can
proceed in parallel. Contract or state-machine changes require coordination and
must land before dependent UI work.

## Risks and Mitigations

| Risk                               | Impact | Mitigation                                                                     |
| ---------------------------------- | ------ | ------------------------------------------------------------------------------ |
| LangGraph API drift                | High   | Capability handshake, normalized adapter, versioned contract fixtures          |
| “Step” semantics vary by graph     | High   | Define node-boundary semantics and expose unsupported capabilities             |
| Stream gaps or duplicate events    | High   | Cursor-based resume, idempotent reducer, reconnect integration tests           |
| Remote URL SSRF or secret leakage  | High   | Server-side allowlist, DNS/IP checks, encryption and redaction tests           |
| Large graphs/payloads freeze UI    | Medium | Incremental layout, virtualization, workers, explicit performance fixtures     |
| Bilingual catalog drift            | Medium | Typed keys and CI parity checks                                                |
| Shared mode implies premature auth | Medium | Keep an auth boundary, ship shared mode without claiming multi-tenant security |

## Plan Decisions Requiring No Further Block

- Initial shared packaging target is an OCI container plus Docker Compose
  example; platform-specific templates are post-v1.
- Graph layout is initially a per-workspace preference, not remote runtime data.
- Compatibility is capability-based. T17 records the exact tested CLI/API
  matrix from representative fixtures before release. The first baseline is
  server `0.11.2` with LangGraph Python `1.2.9`, documented in
  `view/docs/api-reference.md`.
- Authentication/RBAC remains post-v1 as approved by the specification.

## Approval Gate

Implementation starts only after the project owner approves this plan and
`tasks/todo.md`. Each checkpoint requires review before the next phase begins.

## Change Plan: Browser-Style Server Address Bar

### Overview

Replace the connection-management dialog and sidebar action with a single
browser-style address bar in the application header. A user enters a LangGraph
server URL and presses Enter to connect. The BFF still creates an opaque,
server-side connection handle so upstream traffic remains server-side and all
existing graph, run, and checkpoint APIs keep their security boundary.

### Architecture Decisions

- The address bar is the only connection entry point; there is no connection
  name, environment selector, success dialog, or saved-connection picker.
- Normalize addresses before submission. Infer `local` for loopback hosts,
  `docker` for explicitly recognized container hosts, and `remote` for public
  HTTPS targets. The BFF remains authoritative for SSRF validation.
- Store only the last successfully connected URL in browser preferences. Never
  place API keys, URL credentials, or opaque BFF connection IDs in persistent
  browser storage.
- Connecting to another URL is an atomic workspace transition: clear the
  selected graph, run events, thread, checkpoint, and cached queries before
  loading the new server.
- Connection state is visible inside the address bar as idle, connecting,
  connected, limited-capability, or recoverable error feedback.

### Dependency Graph

```text
T19 address model and API boundary
 └─ T20 address-bar UI and workspace transition
     └─ T21 legacy removal, specification, and E2E regression
```

### Checkpoints

- **After T19:** URL normalization/inference and error mapping pass focused
  tests without weakening the server-side connection policy.
- **After T20:** entering a URL and pressing Enter loads graphs; changing the
  URL clears stale runtime state and loads the new server.
- **After T21:** no “Add connection” UI remains, bilingual E2E passes, the
  production build succeeds, and `cli/` remains unchanged.

### Risks and Mitigations

| Risk                                                    | Impact | Mitigation                                                                                |
| ------------------------------------------------------- | ------ | ----------------------------------------------------------------------------------------- |
| Stale graph/run data survives a server switch           | High   | Reset runtime state and invalidate connection-scoped queries atomically                   |
| URL type inference weakens SSRF policy                  | High   | Keep inference advisory and retain authoritative BFF DNS/IP validation                    |
| Rapid Enter presses race connection responses           | Medium | Abort or ignore superseded requests; only the latest submission may activate              |
| Removing the API-key field blocks authenticated servers | Medium | Keep credentials out of the URL; add a separate secure auth affordance only when required |

### Open Questions

None required for implementation. The initial address is
`http://127.0.0.1:2024`; connection occurs on Enter or the trailing connect
button, not automatically on page load.

## Change Plan: Human-in-the-Loop Manual Review

### Overview

Add a production-oriented manual-review flow for dynamic LangGraph interrupts
in the current active session. When a graph requests human input, the workspace
shows the pending operation, permitted decisions, arguments, and context before
resuming the same thread. Standard LangChain HITL tool requests receive a
purpose-built review UI; arbitrary `interrupt()` payloads remain usable through
a guarded JSON response fallback.

Static `interrupt_before` and `interrupt_after` controls remain debugger
breakpoints. They are not presented as approval requests because LangGraph
recommends dynamic `interrupt()` for Human-in-the-loop workflows.

### Architecture Decisions

- Normalize external interrupts in `langgraph-client`. Preserve interrupt ID,
  value, task/node metadata, resumability, and namespace without treating an
  interrupt ID as a checkpoint ID.
- Reconcile streamed interrupts with the latest authoritative `ThreadState`.
  The latest state supplies the checkpoint and all pending task interrupts, so
  refreshes and stream gaps cannot silently lose an approval request.
- Support both Python snake_case and JavaScript camelCase HITL request shapes,
  then expose one internal model: action requests, review configuration, and
  allowed `approve`, `edit`, `reject`, or `respond` decisions.
- Submit an ordered response per action. One interrupt resumes with its value;
  simultaneous interrupts resume with an ID-to-value map as required by
  LangGraph.
- Add a dedicated BFF review-response endpoint. It validates connection,
  thread, checkpoint, pending interrupt IDs, JSON size/depth, decision count,
  and allowed decision types before forwarding `command.resume`.
- Use optimistic concurrency against the current upstream checkpoint, a
  client-generated idempotency key, disabled controls while submitting, and
  explicit `409` stale/already-handled feedback. Upstream state remains the
  source of truth.
- Render untrusted descriptions, arguments, and feedback as escaped text/JSON.
  Telemetry records decision type and identifiers but never tool arguments,
  comments, credentials, or full interrupt payloads.
- Scope review to the approved single active session. Reviewer accounts, RBAC,
  organization approval queues, notifications, and durable compliance audit
  storage remain out of scope until authentication is introduced.

### Dependency Graph

```text
T22 normalized interrupt contract
 ├─ T23 interrupt-aware debugger state
 └─ T24 review response BFF
      └─ T25 review decision UI
           └─ T26 workspace recovery and bilingual integration
                └─ T27 compatibility fixtures and E2E verification
```

### Checkpoints

- **After T22-T24:** real checkpoint identity, multiple interrupts, structured
  resume values, stale requests, and invalid payloads pass contract and server
  tests.
- **After T25-T26:** standard approve/edit/reject/respond and generic JSON
  response flows work in the active workspace, including reload recovery.
- **After T27:** Python and JavaScript fixtures pass bilingual browser journeys,
  `pnpm verify` succeeds, and `cli/` remains unchanged.

### Risks and Mitigations

| Risk                                                                      | Impact | Mitigation                                                                                     |
| ------------------------------------------------------------------------- | ------ | ---------------------------------------------------------------------------------------------- |
| Interrupt ID is confused with checkpoint ID                               | High   | Resolve checkpoint from authoritative thread state and type the identifiers separately         |
| Two reviewers or retries resume the same checkpoint                       | High   | Check current checkpoint/pending IDs, require idempotency key, map upstream conflicts to `409` |
| Python and JavaScript HITL payloads differ                                | High   | Normalize snake_case/camelCase fixtures at the adapter boundary                                |
| Multiple actions are resumed in the wrong order                           | High   | Preserve request order and require exactly one permitted decision per action                   |
| Arbitrary interrupt payloads cause unsafe rendering or oversized requests | High   | Escaped rendering plus bounded JSON validation at browser and BFF boundaries                   |
| Audit logs leak proposed tool arguments                                   | Medium | Record only identifiers, counts, decision types, outcome, and timing                           |

### Authoritative Sources

- Local LangGraph API `0.11.2`: `http://127.0.0.1:2024/openapi.json`
- LangGraph interrupts:
  `https://docs.langchain.com/oss/python/langgraph/interrupts`
- LangChain HITL decisions:
  `https://docs.langchain.com/oss/python/langchain/human-in-the-loop`
- LangGraph server HITL:
  `https://docs.langchain.com/langsmith/add-human-in-the-loop`

### Approval Gate

Implementation of T22-T27 starts after the project owner approves this change
plan and its task checklist.

## Change Plan: Trace Detail Tabs

### Overview

Replace the Trace detail shortcut navigation with mutually exclusive detail
tabs. Selecting Input, Output, or Attributes renders only that
section for the currently selected turn/span. This keeps large payloads and
multi-turn traces readable without stacking every detail in one scroll area.

### Architecture Decisions

- Keep the selected trace turn/span and the selected detail tab as independent
  state. Changing a tree selection resets the detail tab to Input.
- Use real tab semantics (`tablist`, `tab`, and `tabpanel`) rather than scroll
  anchors. Only the active panel remains rendered.
- Preserve `TraceDataView` as the canonical renderer for Input, Output, and
  Attributes; no data-shape or API changes are required.

### Dependency Graph

```text
T28 exclusive Trace detail tabs
  └─ T29 browser and regression verification
```

### Checkpoints

- **After T28:** component tests prove that each tab renders only its matching
  section and changing the selected trace item resets to Input.
- **After T29:** real-time and historical Thread traces pass Chromium E2E;
  large detail payloads do not cause unrelated panels to render.

### Risks and Mitigations

| Risk                                                      | Impact | Mitigation                                                       |
| --------------------------------------------------------- | ------ | ---------------------------------------------------------------- |
| Hidden panels remain mounted and retain large payload DOM | Medium | Conditionally render exactly one active panel                    |
| Tree selection shows a stale tab from the previous span   | Medium | Reset the active detail tab on `selection.key` changes           |
| Visual tabs lack actual interaction semantics             | Medium | Use native buttons with `role="tab"` and `aria-selected`         |
| Existing tests expect all sections simultaneously         | Low    | Update assertions to select each tab before checking its content |

### Open Questions

None. The requested behavior is explicit: only the selected detail category is
visible.

### Approval Gate

Implementation of T28-T29 starts after the project owner approves this change
plan and task checklist.

## Change Plan: Schema-Driven State Input Rows

### Overview

Refactor the run input area into the compact LangSmith-style layout shown in
the reference: a header with a Raw JSON toggle, followed by typed State/Input
field rows that show name, type, and Required/Optional status. Fields remain
collapsed until selected, then expose the existing type-appropriate editor
inline. The submitted payload and LangGraph API contract do not change.

### Architecture Decisions

- Keep `createRunInputModel` as the schema boundary, but enrich its normalized
  field model with a stable presentation kind. UI components must not interpret
  raw JSON Schema independently.
- Split the row shell, type indicator, and expanded editor into focused
  components. `RunInputEditor` remains the orchestration and submission layer.
- Show one expanded field at a time. This keeps large State schemas compact and
  prevents nested object editors from dominating the composer.
- Preserve the current structured/Raw JSON round trip. Switching modes must not
  lose edits, defaults, message values, or optional-field absence.
- Reuse the existing message editor and JSON Schema validation. No server API,
  checkpoint, or `cli/` changes are required.

### Dependency Graph

```text
T30 normalize field presentation metadata
  └─ T31 build collapsible typed field rows
       └─ T32 integrate mode switching and submission
            └─ T33 browser and regression verification
```

### Checkpoints

- **After T30-T31:** representative string, numeric, boolean, object, array, and
  message fields render the correct icon and Required/Optional status and can
  expand independently.
- **After T32:** structured and Raw modes produce the same validated payload;
  optional untouched fields remain absent.
- **After T33:** the real `course-workflow` schema is usable at desktop and
  narrow widths, all quality gates pass, and `cli/` is unchanged.

### Risks and Mitigations

| Risk                                                          | Impact | Mitigation                                                                |
| ------------------------------------------------------------- | ------ | ------------------------------------------------------------------------- |
| JSON Schema unions or `$ref` values show the wrong field type | Medium | Resolve presentation metadata once in the schema model and cover fixtures |
| Switching Raw/structured mode drops unsaved values            | High   | Add round-trip component tests before changing the layout                 |
| Optional booleans are submitted as `false` without user input | High   | Track field presence separately and omit untouched optional values        |
| Large object fields make the list unusable                    | Medium | Keep rows collapsed and allow only one expanded editor                    |
| Message input behavior regresses                              | High   | Reuse `MessageEditor` and preserve its existing submission tests          |

### Open Questions

None. The reference establishes the interaction: compact typed rows, explicit
Required/Optional labels, inline expansion, and a Raw JSON alternative.

### Approval Gate

Implementation of T30-T33 starts after the project owner approves this change
plan and task checklist.

## Change Plan: Generic Interrupt Resume

### Overview

Replace the approval-specific review flow with LangGraph's generic interrupt
contract. When a thread is interrupted, the Studio shows the current state,
one JSON resume editor per pending interrupt, and resumes execution through
`Command(resume=value)` semantics.

### Architecture Decisions

- Derive pending interrupts from the authoritative thread-state response.
- Treat interrupt payloads and resume values as opaque JSON; the Studio must
  not infer approve, edit, reject, or respond actions.
- Keep the web client, server proxy, and LangGraph transport in separate
  modules. The server validates checkpoint freshness and maps simultaneous
  interrupt IDs to their corresponding values.
- Remove the legacy review endpoint, components, normalization model, and
  approval-oriented fixtures rather than maintaining two incompatible flows.

### Dependency Graph

```text
T34 generic interrupt model
  ├── T35 state tree and resume UI
  └── T36 resume stream proxy
       └── T37 regression and browser verification
```

### Checkpoints

- **After T34-T36:** component and service tests prove opaque JSON handling,
  stale-checkpoint protection, and simultaneous interrupt mapping.
- **After T37:** refresh restoration, English/Chinese UI, and the complete
  browser journey pass without any legacy review request.

## Fix Plan: Delayed Interrupt State Visibility

LangGraph may emit the interrupted stream event before the corresponding
checkpoint is visible from `GET /threads/{thread_id}/state`. While the debugger
is interrupted and no pending interrupt is present in the fetched state, poll
the authoritative state at a short interval. Stop immediately after an
interrupt appears or the debugger leaves the interrupted state.

## Change Plan: Viewport-Bounded Left Workspace

### Overview

Keep the desktop workspace within the viewport below the application header.
The left graph/input column must not inherit the height of Thread details on
the right. Its graph and input content may scroll inside the column, while the
run submission/actions area remains visible at the bottom.

### Architecture Decisions

- Establish the viewport height contract at `AppShell`: the shell is exactly
  one dynamic viewport high and the workspace row is allowed to shrink.
- Make each desktop workspace column an independent min-height-zero overflow
  boundary so Thread content cannot increase the left column's height.
- Split `RunComposer` into a shrinkable scrolling body and a non-shrinking
  footer; preserve the existing mobile document flow where appropriate.
- Verify structural layout classes in component tests and the actual sticky
  footer/independent scrolling behavior in Chromium.

### Dependency Graph

```text
T39 viewport-bounded shell and independent columns
  └── T40 scrollable composer body with fixed footer
       └── T41 component and browser regression verification
```

### Checkpoints

- **After T39-T40:** at desktop widths, the workspace consumes only the
  viewport below the header and the left column owns its overflow.
- **After T41:** a long Thread and a long input schema scroll independently,
  the submit/actions footer remains at the bottom, and narrow layouts retain
  usable document flow.

### Risks and Mitigations

| Risk | Impact | Mitigation |
| ---- | ------ | ---------- |
| Nested grid children refuse to shrink | High | Apply `min-h-0` at every grid/flex boundary and test the class contract |
| The graph becomes too short | Medium | Preserve the current graph minimum on narrow layouts and use a bounded desktop row |
| Mobile content becomes clipped | High | Scope viewport locking to the desktop split layout or explicitly verify narrow scrolling |
| Footer covers the final input row | Medium | Use a flex/grid sibling footer, not an overlay, and add bottom-content browser coverage |

### Open Questions

None. “Maximum screen height” is interpreted as the viewport height remaining
below the fixed 3.5rem application header.

### Approval Gate

Implementation of T39-T41 starts after the project owner approves this change
plan and task checklist.
