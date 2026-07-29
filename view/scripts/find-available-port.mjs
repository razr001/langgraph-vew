import { createServer } from 'node:net';

const MAX_PORT = 65_535;

export async function findAvailablePort(startPort, host = '127.0.0.1') {
  if (!Number.isInteger(startPort) || startPort < 1 || startPort > MAX_PORT) {
    throw new RangeError(`Port must be an integer between 1 and ${MAX_PORT}`);
  }

  for (let port = startPort; port <= MAX_PORT; port += 1) {
    if (await canListen(port, host)) {
      return port;
    }
  }

  throw new Error(`No available port found from ${startPort} to ${MAX_PORT}`);
}

function canListen(port, host) {
  return new Promise((resolve, reject) => {
    const server = createServer();

    server.once('error', (error) => {
      if (error.code === 'EADDRINUSE' || error.code === 'EACCES') {
        resolve(false);
        return;
      }

      reject(error);
    });

    server.listen({ host, port, exclusive: true }, () => {
      server.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve(true);
      });
    });
  });
}
