# LangGraph View

> A production-grade, bilingual visual debugger for LangGraph applications.

LangGraph View is an independent web platform for visually debugging LangGraph
applications — a LangSmith Studio-like workflow that connects to any LangGraph
API server started by `langgraph dev`, `langgraph up`, or a compatible remote
endpoint. Inspect graphs as interactive canvases, stream runs, step through
execution, edit checkpoint state, and debug — all from the browser.

The browser never talks to your LangGraph server directly. A server-side proxy
(the BFF) owns credentials, enforces outbound connection policy, and relays
streams; only graph layouts and interface preferences are persisted.

## Features

- **Connect by address** — point at a local or remote LangGraph API server and press Enter.
- **Interactive graph canvas** — discover projects and graphs rendered as a node-and-edge diagram.
- **Schema-driven input composer** — structured fields derived from graph input and state schemas; `messages` renders a role-aware editor, with a raw-JSON fallback.
- **Streamed runs** — watch node inputs, outputs, state changes, events, timing, and errors in real time.
- **Checkpoint debugging** — pause at interrupts, step across execution boundaries, edit state, resume, or fork from an earlier checkpoint.
- **Bilingual UI** — switch the entire interface between English and Simplified Chinese.

## Tech Stack

- **Next.js 16** (App Router, Turbopack) — one app for the React UI and the BFF (API Routes)
- **React 19** · **TypeScript** (strict)
- **Tailwind CSS** + **shadcn/ui** design system
- **@xyflow/react** for graph rendering
- **TanStack Query** for server state · **Zod** for validation
- **i18next** with typed English & Simplified Chinese catalogs
- **pnpm** workspaces + **Turborepo**
- **Vitest** + **React Testing Library** + **Playwright**

## Repository Layout

The TypeScript monorepo lives in `view/`:

```text
view/
  apps/
    web-next/            # Next.js app — React UI + BFF (API Routes)
  packages/
    api-core/            # BFF domain logic: connections, threads, runs, graphs, checkpoints
    debugger-core/       # framework-agnostic execution/debug state machine
    langgraph-client/    # versioned LangGraph API adapter + capability model
    ui/                  # shadcn/ui components and design tokens
    i18n/                # typed en / zh-CN message catalogs
    config/              # shared TypeScript, lint, and test configuration
  tests/
    e2e/                 # Playwright user journeys
    fixtures/            # sanitized LangGraph responses and test graphs
  docs/                  # spec, API reference, deployment, compatibility
  compose.yaml           # production Docker Compose stack
  Dockerfile
```

## Requirements

- **Node.js** `>=24.0.0 <25`
- **pnpm** `>11.17.0 <12` — enable with `corepack enable`

## Getting Started

All commands run from the `view/` directory:

```bash
cd view
pnpm install --frozen-lockfile
pnpm dev
```

The app opens at `http://localhost:3030` (override with `PORT=...`). Enter your
LangGraph server address and press Enter to connect.

> **Windows note:** `langgraph dev` binds the IPv6 loopback (`::1`). Use
> `http://localhost:2024` (the default), not `http://127.0.0.1:2024`, or the
> connection will be refused.

### Connecting to a LangGraph server

Start your LangGraph app in another project, for example:

```bash
langgraph dev   # serves the API on http://localhost:2024
```

Then enter `http://localhost:2024` in the LangGraph View address bar.

## Scripts

Run from `view/`:

| Command | Description |
| --- | --- |
| `pnpm dev` | Start the dev server (UI + BFF) |
| `pnpm build` | Production build |
| `pnpm typecheck` | TypeScript checking across all packages |
| `pnpm lint` | ESLint (`--max-warnings 0`) |
| `pnpm format:check` | Prettier check |
| `pnpm test` | Unit + integration tests (Vitest) |
| `pnpm test:coverage` | Tests with coverage |
| `pnpm test:e2e` | Playwright end-to-end tests |

## Deployment

A Docker Compose stack is included for production:

```bash
docker compose up --build -d
curl --fail http://127.0.0.1:3030/api/health
```

Open `http://127.0.0.1:3030` and enter your LangGraph server address. See
`view/docs/deployment.md` for details.

## Documentation

- `view/docs/spec.md` — living specification
- `view/docs/api-reference.md` — LangGraph API reference
- `view/docs/deployment.md` — deployment guide
- `view/docs/compatibility.md` — runtime compatibility
- `view/docs/performance.md` — performance notes

## License

MIT