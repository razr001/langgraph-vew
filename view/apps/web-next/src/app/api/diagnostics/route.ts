import { getServices } from '@/lib/server/container';
import { ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function GET() {
  return ok(getServices().telemetry.snapshot());
}
