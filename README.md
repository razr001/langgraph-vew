# LangGraph View

[English](./README.md) | [简体中文](./README.zh-CN.md)

A bilingual (English / 简体中文) visual debugger for [LangGraph](https://github.com/langchain-ai/langgraph) applications. Connect to any LangGraph API server (`langgraph dev`, `langgraph up`, or a compatible remote endpoint) and inspect graphs as interactive canvases, stream runs, step through execution, pause at interrupts, edit checkpoint state, and debug — all from the browser.

The browser never talks to your LangGraph server directly. A server-side proxy (BFF) inside the container owns the connection and relays streams; only graph layouts and UI preferences are persisted to disk.

![langgraph-view](./view.png "langgraph-view")

## Quick start

```bash
docker run -d --name langgraph-view \
  -p 3030:3030 \
  -v langgraph-view-data:/data \
  drinkjs/langgraph-view:latest
```

Open <http://localhost:3030> and enter your LangGraph server address in the address bar.

Or with Docker Compose:

```bash
docker compose -f compose.prod.yaml up -d
```

## Connecting to your LangGraph server

Start your LangGraph app in another project, for example:

```bash
langgraph dev      # serves the API on http://localhost:2024
```

Because the BFF runs **inside the container** and connects to your LangGraph server server-side, the address you enter must be reachable from inside the container (not from your browser):

- **Docker Desktop (macOS / Windows):** `http://host.docker.internal:2024`
- **Linux:** `http://172.17.0.1:2024` (default `docker0` gateway), or run with `--add-host=host.docker.internal:host-gateway` and use `http://host.docker.internal:2024`
- **`--network host`:** `http://localhost:2024`

## Environment variables

| Variable | Default (image) | Description |
| --- | --- | --- |
| `LANGGRAPH_VIEW_DATA_DIR` | `/data` | Directory for persisted workspace data (graph layouts, breakpoints, UI preferences). Mount a volume here. |
| `PORT` | `3030` | HTTP port the server listens on. |
| `HOSTNAME` | `0.0.0.0` | Network interface to bind. Keep `0.0.0.0` inside containers so the port is reachable from the host. |
| `NODE_ENV` | `production` | Runtime mode. |
| `NEXT_TELEMETRY_DISABLED` | `1` | Disables Next.js telemetry. |

The LangGraph server address is **not** an environment variable — it is entered at runtime in the UI (stored in your browser) and proxied by the BFF.

## Ports & volumes

- **Port `3030`** — the web UI and BFF (API routes). Override the host port with `-p <host-port>:3030`.
- **Volume at `/data`** — persists workspace data across restarts. Mount a named volume (as above) or a host directory (`-v "$PWD/data:/data"`).

## Health check

The image ships a Docker `HEALTHCHECK` that polls `http://127.0.0.1:3030/api/health`. Check status with:

```bash
docker inspect --format '{{.State.Health.Status}}' langgraph-view
```

## License

MIT