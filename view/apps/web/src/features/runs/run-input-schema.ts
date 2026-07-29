import { resolveLocalSchemaReference } from '../debugger/json-schema.js';

export type JsonObject = Readonly<Record<string, unknown>>;

export type RunInputFieldKind = 'boolean' | 'enum' | 'messages' | 'number' | 'structured' | 'text';

export interface RunInputField {
  readonly kind: RunInputFieldKind;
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
  return 'object';
}

function resolveFieldSchema(schema: JsonObject, root: JsonObject, depth = 0): JsonObject {
  if (depth > 32 || typeof schema.$ref !== 'string') return schema;
  const referenced = resolveLocalSchemaReference(root, schema.$ref);
  return referenced ? { ...resolveFieldSchema(referenced, root, depth + 1), ...schema } : schema;
}

function fieldKind(key: string, schema: JsonObject, type: string): RunInputFieldKind {
  if (key === 'messages') return 'messages';
  if (Array.isArray(schema.enum)) return 'enum';
  if (type === 'boolean') return 'boolean';
  if (type === 'number' || type === 'integer') return 'number';
  if (type === 'object' || type === 'array') return 'structured';
  return 'text';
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
  const stateProperties = properties(stateSchema);
  const fieldCandidates = [
    ...Object.entries(inputProperties).map(([key, schema]) => ({
      key,
      root: inputSchema,
      schema,
    })),
    ...Object.entries(stateProperties)
      .filter(([key]) => !(key in inputProperties))
      .map(([key, schema]) => ({ key, root: stateSchema, schema })),
  ];
  const mergedProperties = Object.fromEntries(
    fieldCandidates.map(({ key, schema }) => [key, schema]),
  );
  const validationProperties = Object.fromEntries(
    Object.entries(mergedProperties).map(([key, schema]) => [
      key,
      key === 'messages' ? messageInputSchema : schema,
    ]),
  );
  const required = new Set([...requiredKeys(stateSchema), ...requiredKeys(inputSchema)]);
  const fields = fieldCandidates.flatMap(({ key, root, schema: candidate }) => {
    if (!isJsonObject(candidate) || !root) return [];
    const schema = resolveFieldSchema(candidate, root);
    const type = fieldType(schema);
    return [
      {
        kind: fieldKind(key, schema, type),
        key,
        label: typeof schema.title === 'string' ? schema.title : key,
        required: required.has(key),
        schema,
        type,
      },
    ];
  });

  return {
    fields,
    schema: {
      type: 'object',
      properties: validationProperties,
      ...(isJsonObject(stateSchema?.definitions) || isJsonObject(inputSchema?.definitions)
        ? {
            definitions: {
              ...(isJsonObject(stateSchema?.definitions) ? stateSchema.definitions : {}),
              ...(isJsonObject(inputSchema?.definitions) ? inputSchema.definitions : {}),
            },
          }
        : {}),
      ...(isJsonObject(stateSchema?.$defs) || isJsonObject(inputSchema?.$defs)
        ? {
            $defs: {
              ...(isJsonObject(stateSchema?.$defs) ? stateSchema.$defs : {}),
              ...(isJsonObject(inputSchema?.$defs) ? inputSchema.$defs : {}),
            },
          }
        : {}),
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
      if (field.required && field.type === 'boolean') return [[field.key, false]];
      if (field.required && field.type === 'string') return [[field.key, '']];
      if (field.required && field.type === 'array') return [[field.key, []]];
      if (field.required && field.type === 'object') return [[field.key, {}]];
      return [];
    }),
  );
}
