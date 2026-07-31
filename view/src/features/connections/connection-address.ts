export type ConnectionKind = 'docker' | 'local' | 'remote';

export interface ConnectionTarget {
  readonly kind: ConnectionKind;
  readonly name: string;
  readonly url: string;
}

export type ConnectionAddressResult =
  | { readonly ok: true; readonly value: ConnectionTarget }
  | { readonly ok: false; readonly code: 'CONNECTION_INPUT_INVALID' };

const schemePattern = /^[a-z][a-z\d+.-]*:\/\//iu;
const dockerHostnames = new Set(['gateway.docker.internal', 'host.docker.internal']);
const addressPreferenceKey = 'langgraph-view.server-address';

export const defaultConnectionAddress = 'http://localhost:2024';

type AddressStorage = Pick<Storage, 'getItem' | 'setItem'>;

function isLoopback(hostname: string): boolean {
  return (
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname === '[::1]' ||
    hostname === '::1'
  );
}

function isDockerHostname(hostname: string): boolean {
  return dockerHostnames.has(hostname) || !hostname.includes('.');
}

export function parseConnectionAddress(input: string): ConnectionAddressResult {
  const value = input.trim();
  if (!value) return { ok: false, code: 'CONNECTION_INPUT_INVALID' };

  const hasExplicitScheme = schemePattern.test(value);
  let url: URL;
  try {
    url = new URL(hasExplicitScheme ? value : `http://${value}`);
  } catch {
    return { ok: false, code: 'CONNECTION_INPUT_INVALID' };
  }

  if (
    (url.protocol !== 'http:' && url.protocol !== 'https:') ||
    url.username ||
    url.password ||
    url.search ||
    url.hash
  ) {
    return { ok: false, code: 'CONNECTION_INPUT_INVALID' };
  }

  const hostname = url.hostname.toLowerCase();
  const kind: ConnectionKind = isLoopback(hostname)
    ? 'local'
    : isDockerHostname(hostname)
      ? 'docker'
      : 'remote';
  if (!hasExplicitScheme && kind === 'remote') url.protocol = 'https:';

  url.pathname = url.pathname.replace(/\/+$/u, '');
  return {
    ok: true,
    value: {
      kind,
      name: url.host,
      url: url.href.replace(/\/$/u, ''),
    },
  };
}

export function readLastConnectedAddress(storage: AddressStorage = localStorage): string {
  const saved = storage.getItem(addressPreferenceKey);
  if (!saved) return defaultConnectionAddress;
  const parsed = parseConnectionAddress(saved);
  return parsed.ok ? parsed.value.url : defaultConnectionAddress;
}

export function saveLastConnectedAddress(
  address: string,
  storage: AddressStorage = localStorage,
): string | undefined {
  const parsed = parseConnectionAddress(address);
  if (!parsed.ok) return undefined;
  storage.setItem(addressPreferenceKey, parsed.value.url);
  return parsed.value.url;
}
