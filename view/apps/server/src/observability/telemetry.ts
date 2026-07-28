export interface Diagnostic {
  readonly name: string;
  readonly attributes: Readonly<Record<string, string | number | boolean>>;
}

const sensitiveKey = /authorization|api[-_]?key|credential|password|secret|token/iu;

export function createTelemetry() {
  const diagnostics: Diagnostic[] = [];
  return {
    record(name: string, attributes: Readonly<Record<string, unknown>> = {}) {
      diagnostics.push({
        name,
        attributes: Object.fromEntries(
          Object.entries(attributes).map(([key, value]) => [
            key,
            sensitiveKey.test(key)
              ? '[REDACTED]'
              : typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
                ? value
                : String(value),
          ]),
        ),
      });
    },
    snapshot(): readonly Diagnostic[] {
      return structuredClone(diagnostics);
    },
  };
}

export type Telemetry = ReturnType<typeof createTelemetry>;
