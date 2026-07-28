# LangGraph API Reference Baseline

## Source

- Interactive documentation:
  `http://127.0.0.1:2024/docs#description/introduction`
- Machine-readable contract: `http://127.0.0.1:2024/openapi.json`
- Runtime information: `http://127.0.0.1:2024/info`
- Inspected: 2026-07-29

This is a locally served, official contract from the LangGraph CLI development
server. It may change when the installed server changes. Tests must use a
sanitized, reviewed fixture rather than depending on a live developer process.

## Detected Runtime

| Field | Value |
|---|---|
| OpenAPI | `3.1.0` |
| API schema version | `0.1.0` |
| Server version | `0.11.2` |
| LangGraph Python | `1.2.9` |
| Host kind | `self-hosted` |

## Endpoints Required by langgraph-view

| Capability | Endpoint family |
|---|---|
| Discover graphs | `POST /assistants/search` |
| Graph topology | `GET /assistants/{assistant_id}/graph` |
| Input/state schemas | `GET /assistants/{assistant_id}/schemas` |
| Threads | `/threads`, `/threads/search`, `/threads/{thread_id}` |
| Current state | `GET /threads/{thread_id}/state` |
| State mutation | `POST /threads/{thread_id}/state` |
| Checkpoint state | `GET /threads/{thread_id}/state/{checkpoint_id}` |
| History | `GET|POST /threads/{thread_id}/history` |
| Stream a run | `POST /threads/{thread_id}/runs/stream` |
| Join/cancel runs | `/threads/{thread_id}/runs/{run_id}/join` and `/cancel` |
| Resumable events | `POST /threads/{thread_id}/stream/events` |
| Protocol commands | `POST /threads/{thread_id}/commands` |
| Capabilities/version | `GET /info` |
| Health | `GET /ok` |

## Confirmed Contract Details

- `ThreadState` includes `values`, `next`, `tasks`, `checkpoint`, `metadata`,
  `created_at`, `parent_checkpoint`, and `interrupts`.
- `ThreadStateUpdate` accepts `values`, `checkpoint`, and `as_node`.
- `CheckpointConfig` supports `thread_id`, `checkpoint_ns`, `checkpoint_id`,
  and `checkpoint_map`.
- Protocol event streams accept `channels`, `namespaces`, `depth`, and `since`;
  `since` is the starting point for resumable-stream investigation.
- `GraphSchema` exposes input, output, state, config, and context schemas.

## Adapter Rules

1. Treat every upstream response as untrusted and validate it.
2. Prefer `/info` plus capability probes over version-string branching.
3. Preserve unknown fields in diagnostic raw views but do not expose them to
   core UI logic.
4. Do not infer breakpoint or fork support solely from endpoint presence; prove
   semantics with fixture-backed contract tests.
5. Map upstream validation, conflict, not-found, and stream errors to stable
   localized diagnostic codes.
