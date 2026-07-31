import { NextResponse } from 'next/server';

export interface ServiceError {
  readonly code: string;
  readonly recoverable: boolean;
}

export function ok<T>(data: T, status = 200) {
  return NextResponse.json({ data }, { status });
}

export function errorResponse(error: ServiceError, status: number) {
  return NextResponse.json({ error }, { status });
}

export function statusFor(code: string, map: Readonly<Record<string, number>>): number {
  return map[code] ?? 502;
}

export const WORKSPACE_ERROR: ServiceError = {
  code: 'WORKSPACE_INPUT_INVALID',
  recoverable: true,
};
