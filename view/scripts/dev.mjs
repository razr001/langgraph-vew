import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { findAvailablePort } from './find-available-port.mjs';

const requestedPort = Number(process.env.PORT ?? 3030);
const host = process.env.HOST ?? '127.0.0.1';
const port = await findAvailablePort(requestedPort, host);

if (port !== requestedPort) {
  console.log(`Port ${requestedPort} is in use; using port ${port} instead.`);
}

const nextBin = fileURLToPath(import.meta.resolve('next/dist/bin/next'));
const child = spawn(process.execPath, [nextBin, 'dev'], {
  env: { ...process.env, PORT: String(port) },
  stdio: 'inherit',
});

child.once('error', (error) => {
  console.error(error);
  process.exitCode = 1;
});

child.once('exit', (code, signal) => {
  if (signal) {
    process.kill(process.pid, signal);
    return;
  }

  process.exitCode = code ?? 1;
});
