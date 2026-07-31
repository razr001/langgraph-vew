# Implementation Plan: Multi-user connections

## Overview
Allow multiple browsers (users) to connect to the LangGraph View BFF simultaneously without evicting each other. Each browser gets a stable per-user UUID in localStorage, generated on first connect and sent to the server. The server scopes each user's connection slot so a reconnect replaces only that user's own connection, while distinct users keep their own connections side by side.

## Architecture Decisions
- **Per-browser client UUID in localStorage** (`langgraph-view.client-id`), generated lazily on first connect via `crypto.randomUUID()`. This is the user identity requested by the user ("use this UUID to distinguish different users").
- **Connection store becomes multi-slot**: keyed by `connectionId` for lookups, with a `clientId -> connectionId` index for per-user eviction. `save(connection, clientId)` removes the client's previous connection before inserting the new one; `get(connectionId)` is unchanged so all existing services and routes keep working untouched.
- **Client UUID travels on the connect request only**, via header `x-langgraph-view-client-id`. Subsequent requests already isolate users through the `connectionId` path param, so the ~14 connection-scoped routes and their services need no changes. This keeps the change surgical and avoids touching every fetch call site.
- **Server validates the header** (UUID v4) at `POST /api/connections`; missing or invalid -> 422 `CONNECTION_INPUT_INVALID` (reuses the client's existing four-code error mapping).
- `connectToAddress` stays pure: `clientId` is an option, so node-env unit tests never touch `localStorage`.

## Task List

### Phase 1: Server foundation
- [ ] Task 1: Multi-slot connection store with per-client eviction
- [ ] Task 2: connectionService.create accepts clientId
- [ ] Task 3: Connect route validates and forwards the client id header

### Checkpoint: Server foundation
- [ ] Store, service, and route unit tests pass

### Phase 2: Client identity and wiring
- [ ] Task 4: Client identity module (localStorage UUID)
- [ ] Task 5: connectToAddress and coordinator forward clientId; wire into ConnectionAddressBar

### Checkpoint: End-to-end
- [ ] Two clients coexist; reconnect evicts only the user's own connection

### Phase 3: Verification
- [ ] Task 6: Multi-user coexistence regression test
- [ ] Task 7: pnpm verify green

## Risks and Mitigations
| Risk | Impact | Mitigation |
|------|--------|------------|
| Missing clientId header in a route test | Med | Extend `jsonBody` helper to accept extra headers; update all postConnection tests |
| node-env test touches localStorage | Med | clientId is an option; connectToAddress never auto-reads storage |
| Stale connections after server restart | Low | In-memory store resets on restart; acceptable for a local dev tool |
| Plan docs break prettier --check | Low | Add `tasks/` to .prettierignore (dev artifacts, not source) |

## Open Questions
- None. Design is self-contained; per-route ownership enforcement is intentionally omitted to keep the change minimal (connectionId already isolates users).