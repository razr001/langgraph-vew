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

export function matchesJsonSchema(value: unknown, schema: JsonSchema): boolean {
  if (!matchesType(value, schema.type)) return false;
  if (Array.isArray(schema.enum) && !schema.enum.some((item) => Object.is(item, value))) {
    return false;
  }
  if (Array.isArray(schema.anyOf)) {
    return schema.anyOf.some(
      (candidate) => isRecord(candidate) && matchesJsonSchema(value, candidate),
    );
  }
  if (Array.isArray(schema.oneOf)) {
    return (
      schema.oneOf.filter((candidate) => isRecord(candidate) && matchesJsonSchema(value, candidate))
        .length === 1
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
          !matchesJsonSchema(value[key], propertySchema)
        ) {
          return false;
        }
      }
    }
  }
  if (Array.isArray(value) && isRecord(schema.items)) {
    return value.every((item) => matchesJsonSchema(item, schema.items as JsonSchema));
  }
  return true;
}
