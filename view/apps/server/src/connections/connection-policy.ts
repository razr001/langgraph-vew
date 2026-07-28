import { isIP } from 'node:net';

export type ConnectionKind = 'docker' | 'local' | 'remote';

export type TargetValidationResult =
  | { readonly ok: true; readonly url: URL }
  | {
      readonly ok: false;
      readonly code:
        | 'HTTPS_REQUIRED'
        | 'DNS_RESOLUTION_FAILED'
        | 'LOCAL_HOST_REQUIRED'
        | 'PRIVATE_ADDRESS_BLOCKED'
        | 'PROTOCOL_NOT_ALLOWED'
        | 'URL_CREDENTIALS_FORBIDDEN'
        | 'URL_INVALID';
    };

export type HostResolver = (hostname: string) => Promise<readonly string[]>;

function isPrivateIpv4(address: string): boolean {
  const [first = 0, second = 0] = address.split('.').map(Number);
  return (
    first === 0 ||
    first === 10 ||
    first === 127 ||
    (first === 100 && second >= 64 && second <= 127) ||
    (first === 169 && second === 254) ||
    (first === 172 && second >= 16 && second <= 31) ||
    (first === 192 && second === 168) ||
    (first === 198 && (second === 18 || second === 19)) ||
    first >= 224
  );
}

function isPrivateAddress(address: string): boolean {
  if (isIP(address) === 4) {
    return isPrivateIpv4(address);
  }

  const normalized = address.toLowerCase();
  return (
    normalized === '::' ||
    normalized === '::1' ||
    normalized.startsWith('fc') ||
    normalized.startsWith('fd') ||
    /^fe[89ab]/u.test(normalized) ||
    normalized.startsWith('::ffff:127.') ||
    normalized.startsWith('::ffff:10.') ||
    normalized.startsWith('::ffff:192.168.')
  );
}

function isLoopbackHostname(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  );
}

export async function validateConnectionTarget(
  target: { readonly kind: ConnectionKind; readonly url: string },
  resolveHost: HostResolver,
): Promise<TargetValidationResult> {
  let url: URL;
  try {
    url = new URL(target.url);
  } catch {
    return { ok: false, code: 'URL_INVALID' };
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, code: 'PROTOCOL_NOT_ALLOWED' };
  }
  if (url.username || url.password) {
    return { ok: false, code: 'URL_CREDENTIALS_FORBIDDEN' };
  }
  if (target.kind === 'remote' && url.protocol !== 'https:') {
    return { ok: false, code: 'HTTPS_REQUIRED' };
  }
  if (target.kind === 'local' && !isLoopbackHostname(url.hostname)) {
    return { ok: false, code: 'LOCAL_HOST_REQUIRED' };
  }

  let addresses: readonly string[];
  try {
    addresses = await resolveHost(url.hostname);
  } catch {
    return { ok: false, code: 'DNS_RESOLUTION_FAILED' };
  }
  if (addresses.length === 0) return { ok: false, code: 'DNS_RESOLUTION_FAILED' };
  if (target.kind === 'remote' && addresses.some(isPrivateAddress)) {
    return { ok: false, code: 'PRIVATE_ADDRESS_BLOCKED' };
  }

  url.pathname = url.pathname.replace(/\/+$/u, '');
  return { ok: true, url };
}
