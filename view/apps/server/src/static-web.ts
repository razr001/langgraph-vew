import { existsSync, readFileSync } from 'node:fs';
import { extname, resolve, sep } from 'node:path';

import type { FastifyInstance, FastifyReply } from 'fastify';

const contentTypes: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
};

export function registerStaticWeb(app: FastifyInstance, directory: string) {
  const root = resolve(directory);
  function send(pathname: string, reply: FastifyReply) {
    const requested = resolve(root, pathname.replace(/^[/\\]+/u, ''));
    const safePath = requested === root || requested.startsWith(`${root}${sep}`);
    const file = safePath && existsSync(requested) ? requested : resolve(root, 'index.html');
    if (!existsSync(file)) return reply.code(404).send({ error: 'WEB_ASSET_NOT_FOUND' });
    return reply
      .type(contentTypes[extname(file)] ?? 'application/octet-stream')
      .send(readFileSync(file));
  }
  app.get('/', (_request, reply) => send('index.html', reply));
  app.get<{ Params: { '*': string } }>('/*', (request, reply) => send(request.params['*'], reply));
}
