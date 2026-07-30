# syntax=docker/dockerfile:1.7
FROM node:24-alpine AS build
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json tsconfig.json ./
COPY apps ./apps
COPY packages ./packages
COPY scripts ./scripts
COPY tests/fixtures/langgraph-contracts.json ./tests/fixtures/langgraph-contracts.json
RUN pnpm install --frozen-lockfile
RUN pnpm build

FROM node:24-alpine AS runtime
ENV HOST=0.0.0.0 PORT=3030 NODE_ENV=production \
    LANGGRAPH_VIEW_DATA_DIR=/data
WORKDIR /app
COPY --from=build /app/apps/web-next/.next/standalone ./
COPY --from=build /app/apps/web-next/.next/static ./apps/web-next/.next/static
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 3030
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3030/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "apps/web-next/server.js"]
