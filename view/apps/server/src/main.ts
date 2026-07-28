import { buildApp } from './app.js';

const host = process.env.HOST ?? '127.0.0.1';
const port = Number(process.env.PORT ?? 3030);
const app = buildApp();

await app.listen({ host, port });

async function close() {
  await app.close();
  process.exitCode = 0;
}

process.once('SIGINT', () => void close());
process.once('SIGTERM', () => void close());
