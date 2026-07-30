import * as z from 'zod';

/** Zod schema for a list of node names used as checkpoint interrupts. */
export const nodeNamesSchema = z
  .array(z.string().trim().min(1).max(256))
  .max(200)
  .optional();

/** Deduplicate a list of node names, preserving first-occurrence order. */
export function dedupeNodeNames(names: readonly string[] | undefined): readonly string[] {
  if (!names || names.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const name of names) {
    if (!seen.has(name)) {
      seen.add(name);
      result.push(name);
    }
  }
  return result;
}

/** Build the upstream `interrupt_before` / `interrupt_after` body fields. */
export function interruptParams(
  interruptBefore: readonly string[],
  interruptAfter: readonly string[],
): Record<string, string[]> {
  return {
    ...(interruptBefore.length > 0 ? { interrupt_before: [...interruptBefore] } : {}),
    ...(interruptAfter.length > 0 ? { interrupt_after: [...interruptAfter] } : {}),
  };
}

// The `events` stream mode causes the LangGraph server to ignore checkpoint
// interrupts (interrupt_before / interrupt_after), so a run completes instead
// of pausing. When checkpoint interrupts are requested, stream `updates` only;
// otherwise keep `events` + `updates` for rich node-lifecycle events.
export function streamModeFor(hasCheckpointInterrupt: boolean): readonly string[] {
  return hasCheckpointInterrupt ? ['updates'] : ['events', 'updates'];
}