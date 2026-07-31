import { NextRequest } from 'next/server';

export type NextInit = NonNullable<ConstructorParameters<typeof NextRequest>[1]>;

export function req(url: string, init?: NextInit): NextRequest {
  return new NextRequest(`http://localhost${url}`, init);
}

export function ctx<T extends Record<string, string>>(params: T): { params: Promise<T> } {
  return { params: Promise.resolve(params) };
}

export function jsonBody(body: unknown, headers: Record<string, string> = {}): NextInit {
  return {
    method: 'POST',
    body: JSON.stringify(body),
    headers: { 'content-type': 'application/json', ...headers },
  };
}
