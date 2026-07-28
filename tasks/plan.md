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
  runtime state only in LangGraph; persist connection and layout metadata
  through a replaceable local storage adapter.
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

| Risk | Impact | Mitigation |
|---|---|---|
| LangGraph API drift | High | Capability handshake, normalized adapter, versioned contract fixtures |
| “Step” semantics vary by graph | High | Define node-boundary semantics and expose unsupported capabilities |
| Stream gaps or duplicate events | High | Cursor-based resume, idempotent reducer, reconnect integration tests |
| Remote URL SSRF or secret leakage | High | Server-side allowlist, DNS/IP checks, encryption and redaction tests |
| Large graphs/payloads freeze UI | Medium | Incremental layout, virtualization, workers, explicit performance fixtures |
| Bilingual catalog drift | Medium | Typed keys and CI parity checks |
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
