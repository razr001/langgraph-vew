export const HITL_DECISIONS = ['approve', 'edit', 'reject', 'respond'] as const;

export type HitlDecisionType = (typeof HITL_DECISIONS)[number];

export interface HitlAction {
  readonly name: string;
  readonly arguments: Readonly<Record<string, unknown>>;
  readonly description?: string | undefined;
  readonly allowedDecisions: readonly HitlDecisionType[];
  readonly argumentsSchema?: Readonly<Record<string, unknown>> | undefined;
}

export interface HitlRequest {
  readonly actions: readonly HitlAction[];
}

const decisionSet = new Set<string>(HITL_DECISIONS);
const MAX_ACTIONS = 50;
const MAX_NAME_LENGTH = 256;
const MAX_DESCRIPTION_LENGTH = 10_000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readAlias(record: Record<string, unknown>, snake: string, camel: string): unknown {
  return record[snake] ?? record[camel];
}

function readRequiredName(value: unknown): string | undefined {
  return typeof value === 'string' && value.length > 0 && value.length <= MAX_NAME_LENGTH
    ? value
    : undefined;
}

export function normalizeHitlRequest(value: unknown): HitlRequest | undefined {
  if (!isRecord(value)) return undefined;
  const actionValues = readAlias(value, 'action_requests', 'actionRequests');
  const configValues = readAlias(value, 'review_configs', 'reviewConfigs');
  if (
    !Array.isArray(actionValues) ||
    !Array.isArray(configValues) ||
    actionValues.length === 0 ||
    actionValues.length > MAX_ACTIONS ||
    actionValues.length !== configValues.length
  ) {
    return undefined;
  }

  const actions: HitlAction[] = [];
  for (const [index, actionValue] of actionValues.entries()) {
    const configValue: unknown = configValues[index];
    if (!isRecord(actionValue) || !isRecord(configValue)) return undefined;

    const name = readRequiredName(actionValue.name);
    const configName = readRequiredName(readAlias(configValue, 'action_name', 'actionName'));
    const argumentsValue = actionValue.arguments ?? actionValue.args;
    const allowedValue = readAlias(configValue, 'allowed_decisions', 'allowedDecisions');
    if (
      !name ||
      configName !== name ||
      !isRecord(argumentsValue) ||
      !Array.isArray(allowedValue) ||
      allowedValue.length === 0
    ) {
      return undefined;
    }

    const allowedDecisions: HitlDecisionType[] = [];
    for (const decision of allowedValue) {
      if (typeof decision !== 'string' || !decisionSet.has(decision)) return undefined;
      if (!allowedDecisions.includes(decision as HitlDecisionType)) {
        allowedDecisions.push(decision as HitlDecisionType);
      }
    }

    const description = actionValue.description;
    if (
      description !== undefined &&
      (typeof description !== 'string' || description.length > MAX_DESCRIPTION_LENGTH)
    ) {
      return undefined;
    }
    const argumentsSchema = readAlias(configValue, 'args_schema', 'argsSchema');
    if (argumentsSchema !== undefined && !isRecord(argumentsSchema)) return undefined;

    actions.push({
      name,
      arguments: argumentsValue,
      allowedDecisions,
      ...(description === undefined ? {} : { description }),
      ...(argumentsSchema === undefined ? {} : { argumentsSchema }),
    });
  }

  return { actions };
}
