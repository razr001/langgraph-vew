import { createServer } from 'node:net';

import { afterEach, describe, expect, it } from 'vitest';

import { findAvailablePort } from './find-available-port.mjs';

const servers = [];

afterEach(async () => {
  await Promise.all(
    servers.splice(0).map(
      (server) =>
        new Promise((resolve, reject) => {
          server.close((error) => (error ? reject(error) : resolve()));
        }),
    ),
  );
});

async function occupyPort(port = 0) {
  const server = createServer();
  servers.push(server);

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Expected the test server to listen on a TCP port');
  }

  return address.port;
}

async function getAvailablePort() {
  const port = await occupyPort();
  const server = servers.pop();
  await new Promise((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
  return port;
}

describe('findAvailablePort', () => {
  it('returns the requested port when it is available', async () => {
    const availablePort = await getAvailablePort();

    expect(await findAvailablePort(availablePort)).toBe(availablePort);
  });

  it('selects the next port when the requested port is occupied', async () => {
    const occupiedPort = await occupyPort();

    expect(await findAvailablePort(occupiedPort)).toBeGreaterThan(occupiedPort);
  });
});
