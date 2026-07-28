export type JsonObject = Readonly<Record<string, unknown>>;

export interface RunInputField {
  readonly key: string;
  readonly label: string;
  readonly required: boolean;
  readonly schema: JsonObject;
  readonly type: string;
}

export interface RunInputModel {
  readonly fields: readonly RunInputField[];
  readonly schema: JsonObject;
}

export function isJsonObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function properties(schema: JsonObject | undefined): Readonly<Record<string, unknown>> {
  return schema && isJsonObject(schema.properties) ? schema.properties : {};
}

function requiredKeys(schema: JsonObject | undefined): readonly string[] {
  return schema && Array.isArray(schema.required)
    ? schema.required.filter((key): key is string => typeof key === 'string')
    : [];
}

function fieldType(schema: JsonObject): string {
  if (typeof schema.type === 'string') return schema.type;
  if (Array.isArray(schema.type)) {
    return (
      schema.type.find((type): type is string => typeof type === 'string' && type !== 'null') ??
      'string'
    );
  }
  return isJsonObject(schema.properties) ? 'object' : 'string';
}

const messageInputSchema: JsonObject = {
  type: 'array',
  items: {
    type: 'object',
    required: ['role', 'content'],
    properties: {
      role: { type: 'string' },
      content: { type: 'string' },
    },
  },
};

export function createRunInputModel(
  inputSchema: JsonObject | undefined,
  stateSchema: JsonObject | undefined,
): RunInputModel {
  const inputProperties = properties(inputSchema);
  const stateOnlyProperties = Object.fromEntries(
    Object.entries(properties(stateSchema)).filter(([key]) => !(key in inputProperties)),
  );
  const mergedProperties = { ...inputProperties, ...stateOnlyProperties };
  const validationProperties = Object.fromEntries(
    Object.entries(mergedProperties).map(([key, schema]) => [
      key,
      key === 'messages' ? messageInputSchema : schema,
    ]),
  );
  const required = new Set([...requiredKeys(stateSchema), ...requiredKeys(inputSchema)]);
  const fields = Object.entries(mergedProperties).flatMap(([key, candidate]) => {
    if (!isJsonObject(candidate)) return [];
    return [
      {
        key,
        label: typeof candidate.title === 'string' ? candidate.title : key,
        required: required.has(key),
        schema: candidate,
        type: fieldType(candidate),
      },
    ];
  });

  return {
    fields,
    schema: {
      type: 'object',
      properties: validationProperties,
      ...(required.size > 0 ? { required: [...required] } : {}),
    },
  };
}

export function createInitialRunInput(model: RunInputModel): Record<string, unknown> {
  return Object.fromEntries(
    model.fields.flatMap((field) => {
      if ('default' in field.schema) return [[field.key, field.schema.default]];
      if (field.key === 'messages') {
        return [[field.key, [{ role: 'user', content: '' }]]];
      }
      if (field.type === 'boolean') return [[field.key, false]];
      if (field.required && field.type === 'string') return [[field.key, '']];
      if (field.required && field.type === 'array') return [[field.key, []]];
      if (field.required && field.type === 'object') return [[field.key, {}]];
      return [];
    }),
  );
}
