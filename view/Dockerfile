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
    LANGGRAPH_VIEW_DATA_DIR=/data \
    LANGGRAPH_VIEW_WEB_DIR=/app/apps/web/dist
WORKDIR /app
RUN corepack enable
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/apps/server/package.json ./apps/server/package.json
COPY --from=build /app/apps/server/node_modules ./apps/server/node_modules
COPY --from=build /app/apps/server/dist ./apps/server/dist
COPY --from=build /app/apps/web/dist ./apps/web/dist
COPY --from=build /app/packages ./packages
RUN mkdir -p /data && chown -R node:node /app /data
USER node
EXPOSE 3030
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3030/api/health').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "apps/server/dist/main.js"]
