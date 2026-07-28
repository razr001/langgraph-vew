# langgraph-view Engineering Rules

## Boundaries

- Product changes stay under `view/`; `../cli/` is read-only reference source.
- `apps/web` renders UI and orchestrates use cases. It never calls LangGraph
  upstream APIs directly.
- `apps/server` owns HTTP transport, credentials, security policy, persistence,
  and upstream adapters. Route handlers delegate instead of containing domain
  logic.
- `packages/langgraph-client` owns upstream DTO validation and normalized
  LangGraph contracts.
- `packages/debugger-core` contains deterministic, framework-independent debug
  state and transitions.
- `packages/ui` contains reusable presentation primitives, not product-domain
  behavior.
- `packages/i18n` owns typed user-facing messages. No hard-coded UI strings.
- `packages/config` contains build-time configuration only.

## Dependency Direction

Dependencies point inward toward contracts and pure domain logic:

```text
apps/web ──> debugger-core, langgraph-client, ui, i18n
apps/server ──> debugger-core, langgraph-client
ui ──> i18n (only when a primitive owns accessible copy)
debugger-core ──> no framework or transport package
langgraph-client ──> validation/runtime utilities only
```

Circular workspace dependencies are forbidden. Cross-package imports use public
package exports and the `workspace:` protocol; never import another package's
internal source path.

## Maintainability

- Keep files focused; split files approaching 300 lines unless cohesion clearly
  benefits from keeping them together.
- Prefer explicit domain types and dependency injection at infrastructure
  boundaries over global singletons.
- Keep React components declarative; move network, state-machine, validation,
  and transformation logic into hooks or domain packages.
- Validate all external data before it crosses into domain code.
- Add tests beside behavior as `*.test.ts` or `*.test.tsx`.
- Use named exports, strict TypeScript, two-space indentation, single quotes,
  semicolons, and trailing commas.
