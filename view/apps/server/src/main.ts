import { join } from 'node:path';

import { buildApp } from './app.js';
import { createWorkspaceConnectionStore } from './connections/connection-store.js';
import { createFileWorkspaceStore } from './storage/workspace-store.js';
import { createEncryptedFileSecretStore } from './security/secret-store.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3030);
const dataDirectory = process.env.LANGGRAPH_VIEW_DATA_DIR ?? join(process.cwd(), '.data');
const workspaceStore = createFileWorkspaceStore(join(dataDirectory, 'workspace.json'));
const configuredSecret = process.env.LANGGRAPH_VIEW_SECRET_KEY;
const secretStore = configuredSecret
  ? createEncryptedFileSecretStore(
      join(dataDirectory, 'secrets.json'),
      createHash('sha256').update(configuredSecret).digest(),
    )
  : undefined;
const app = buildApp({
  workspaceStore,
  connectionStore: createWorkspaceConnectionStore(workspaceStore, secretStore),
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
import { createHash } from 'node:crypto';
