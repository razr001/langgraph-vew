# Multi-user connections - Task list

## Phase 1: Server foundation
- [ ] T1: Multi-slot connection store with per-client eviction (`src/lib/server/connections/connection-store.ts` + test)
- [ ] T2: `connectionService.create(input, clientId)` passes clientId to store.save (`connection-service.ts` + tests)
- [ ] T3: `POST /api/connections` validates `x-langgraph-view-client-id` header and forwards it (`route.ts`, `__tests__/helpers.ts`, route tests)

## Phase 2: Client identity and wiring
- [ ] T4: Client identity module `src/features/connections/client-identity.ts` (localStorage UUID, lazy generate)
- [ ] T5: `connectToAddress` / coordinator forward clientId; `ConnectionAddressBar` calls `ensureClientId` (`connection-api.ts`, `connection-address-bar.tsx` + tests)

## Phase 3: Verification
- [ ] T6: Multi-user coexistence regression test (store-level: two clients both retrievable; reconnect evicts only own)
- [ ] T7: `pnpm verify` green (format:check, lint, typecheck, test:coverage, build)