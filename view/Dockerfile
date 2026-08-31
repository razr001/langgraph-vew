# syntax=docker/dockerfile:1.7

# ---- build ----
# Produces the Next.js standalone output (see next.config.ts `output: 'standalone'`).
FROM node:24-alpine AS build
ENV NEXT_TELEMETRY_DISABLED=1 \
    COREPACK_ENABLE_DOWNLOAD_PROMPT=0
WORKDIR /app
RUN corepack enable
# Install dependencies first so the layer is cached unless the lockfile changes.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
# Bring in the rest of the application source and build.
COPY . .
RUN pnpm build

# ---- runtime ----
# Minimal image: only the standalone server + static assets, no node_modules.
FROM node:24-alpine AS runtime
ARG APP_VERSION=1.0.0
LABEL org.opencontainers.image.title="langgraph-view" \
      org.opencontainers.image.description="A production-grade visual debugger for LangGraph" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.version="${APP_VERSION}"
# standalone server.js reads HOSTNAME (not HOST) and PORT.
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    HOSTNAME=0.0.0.0 \
    PORT=3030 \
    LANGGRAPH_VIEW_DATA_DIR=/data
WORKDIR /app
RUN mkdir -p /data && chown -R node:node /data
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
USER node
EXPOSE 3030
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3030/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server.js"]