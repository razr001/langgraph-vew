import { join } from 'node:path';

import { buildApp } from './app.js';
import { createInMemoryConnectionStore } from './connections/connection-store.js';
import { createFileWorkspaceStore } from './storage/workspace-store.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3030);
const dataDirectory = process.env.LANGGRAPH_VIEW_DATA_DIR ?? join(process.cwd(), '.data');
const workspaceStore = createFileWorkspaceStore(join(dataDirectory, 'workspace.json'));
const app = buildApp({
  workspaceStore,
  connectionStore: createInMemoryConnectionStore(),
  ...(process.env.LANGGRAPH_VIEW_WEB_DIR
    ? { webDirectory: process.env.LANGGRAPH_VIEW_WEB_DIR }
    : {}),
});

await app.listen({ host, port });

async function close() {
  await app.close();
  process.exitCode = 0;
}

process.once('SIGINT', () => void close());
process.once('SIGTERM', () => void close());
