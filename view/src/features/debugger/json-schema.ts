type JsonSchema = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function matchesType(value: unknown, type: unknown): boolean {
  if (Array.isArray(type)) return type.some((candidate) => matchesType(value, candidate));
  switch (type) {
    case 'array':
      return Array.isArray(value);
    case 'boolean':
      return typeof value === 'boolean';
    case 'integer':
      return typeof value === 'number' && Number.isInteger(value);
    case 'null':
      return value === null;
    case 'number':
      return typeof value === 'number' && Number.isFinite(value);
    case 'object':
      return isRecord(value);
    case 'string':
      return typeof value === 'string';
    default:
      return true;
  }
}

export function resolveLocalSchemaReference(
  root: JsonSchema,
  reference: string,
): JsonSchema | undefined {
  if (!reference.startsWith('#/')) return undefined;
  let current: unknown = root;
  for (const encodedSegment of reference.slice(2).split('/')) {
    if (!isRecord(current)) return undefined;
    const segment = encodedSegment.replaceAll('~1', '/').replaceAll('~0', '~');
    current = current[segment];
  }
  return isRecord(current) ? current : undefined;
}

function matchesSchema(
  value: unknown,
  schema: JsonSchema,
  root: JsonSchema,
  depth: number,
): boolean {
  if (depth > 128) return true;
  if (typeof schema.$ref === 'string') {
    const referenced = resolveLocalSchemaReference(root, schema.$ref);
    if (referenced && !matchesSchema(value, referenced, root, depth + 1)) return false;
  }
  if (!matchesType(value, schema.type)) return false;
  if ('const' in schema && !Object.is(schema.const, value)) return false;
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => Object.is(item, value))) {
    return false;
  }
  if (
    Array.isArray(schema.allOf) &&
    !schema.allOf.every(
      (candidate) => !isRecord(candidate) || matchesSchema(value, candidate, root, depth + 1),
    )
  ) {
    return false;
  }
  if (Array.isArray(schema.anyOf)) {
    return schema.anyOf.some(
      (candidate) => isRecord(candidate) && matchesSchema(value, candidate, root, depth + 1),
    );
  }
  if (Array.isArray(schema.oneOf)) {
    return (
      schema.oneOf.filter(
        (candidate) => isRecord(candidate) && matchesSchema(value, candidate, root, depth + 1),
      ).length === 1
    );
  }
  if (isRecord(value)) {
    if (
      Array.isArray(schema.required) &&
      schema.required.some((key) => typeof key === 'string' && !(key in value))
    ) {
      return false;
    }
    if (isRecord(schema.properties)) {
      for (const [key, propertySchema] of Object.entries(schema.properties)) {
        if (
          key in value &&
          isRecord(propertySchema) &&
          !matchesSchema(value[key], propertySchema, root, depth + 1)
        ) {
          return false;
        }
      }
    }
  }
  if (Array.isArray(value) && isRecord(schema.items)) {
    return value.every((item) => matchesSchema(item, schema.items as JsonSchema, root, depth + 1));
  }
  return true;
}

export function matchesJsonSchema(value: unknown, schema: JsonSchema): boolean {
  return matchesSchema(value, schema, schema, 0);
}
