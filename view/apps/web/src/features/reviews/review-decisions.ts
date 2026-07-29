import type { HitlRequest } from '@langgraph-view/langgraph-client';

export interface PendingReviewInterrupt {
  readonly interruptId?: string | undefined;
  readonly value: unknown;
  readonly namespace: readonly string[];
  readonly resumable?: boolean | undefined;
  readonly when?: string | undefined;
  readonly taskId?: string | undefined;
  readonly nodeId: string;
  readonly hitl?: HitlRequest | undefined;
}

export interface PendingReviewSnapshot {
  readonly checkpointId: string;
  readonly interrupts: readonly PendingReviewInterrupt[];
}

export type ReviewDecisionDraft =
  | { readonly type: 'approve' }
  | { readonly type: 'edit'; readonly argumentsSource: string }
  | { readonly type: 'reject'; readonly message: string }
  | { readonly type: 'respond'; readonly message: string };

export type ReviewDraft =
  | {
      readonly kind: 'hitl';
      readonly decisions: readonly (ReviewDecisionDraft | undefined)[];
    }
  | { readonly kind: 'generic'; readonly valueSource: string };

export type ReviewDecision =
  | { readonly type: 'approve' }
  | {
      readonly type: 'edit';
      readonly editedAction: {
        readonly name: string;
        readonly arguments: Readonly<Record<string, unknown>>;
      };
    }
  | { readonly type: 'reject'; readonly message: string }
  | { readonly type: 'respond'; readonly message: string };

export type ReviewResponse =
  | {
      readonly interruptId?: string | undefined;
      readonly response: {
        readonly kind: 'hitl';
        readonly decisions: readonly ReviewDecision[];
      };
    }
  | {
      readonly interruptId?: string | undefined;
      readonly response: { readonly kind: 'generic'; readonly value: unknown };
    };

export type ReviewBuildError =
  'REVIEW_DECISION_INVALID' | 'REVIEW_INCOMPLETE' | 'REVIEW_JSON_INVALID';

function isRecord(value: unknown): value is Readonly<Record<string, unknown>> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function createReviewDrafts(snapshot: PendingReviewSnapshot): readonly ReviewDraft[] {
  return snapshot.interrupts.map((interrupt) =>
    interrupt.hitl
      ? {
          kind: 'hitl',
          decisions: Array.from<ReviewDecisionDraft | undefined>({
            length: interrupt.hitl.actions.length,
          }),
        }
      : { kind: 'generic', valueSource: '' },
  );
}

export function updateActionDecision(
  drafts: readonly ReviewDraft[],
  interruptIndex: number,
  actionIndex: number,
  decision: ReviewDecisionDraft,
): readonly ReviewDraft[] {
  return drafts.map((draft, index) => {
    if (index !== interruptIndex || draft.kind !== 'hitl') return draft;
    const decisions = [...draft.decisions];
    decisions[actionIndex] = decision;
    return { ...draft, decisions };
  });
}

export function updateGenericResponse(
  drafts: readonly ReviewDraft[],
  interruptIndex: number,
  valueSource: string,
): readonly ReviewDraft[] {
  return drafts.map((draft, index) =>
    index === interruptIndex && draft.kind === 'generic' ? { ...draft, valueSource } : draft,
  );
}

function buildDecision(
  draft: ReviewDecisionDraft,
  action: HitlRequest['actions'][number],
): ReviewDecision | ReviewBuildError {
  if (!action.allowedDecisions.includes(draft.type)) return 'REVIEW_DECISION_INVALID';
  if (draft.type === 'approve') return draft;
  if (draft.type === 'reject' || draft.type === 'respond') {
    const message = draft.message.trim();
    return message ? { type: draft.type, message } : 'REVIEW_INCOMPLETE';
  }
  try {
    const argumentsValue = JSON.parse(draft.argumentsSource) as unknown;
    return isRecord(argumentsValue)
      ? {
          type: 'edit',
          editedAction: { name: action.name, arguments: argumentsValue },
        }
      : 'REVIEW_JSON_INVALID';
  } catch {
    return 'REVIEW_JSON_INVALID';
  }
}

export function buildReviewResponses(
  snapshot: PendingReviewSnapshot,
  drafts: readonly ReviewDraft[],
):
  | { readonly ok: true; readonly value: readonly ReviewResponse[] }
  | { readonly ok: false; readonly error: ReviewBuildError } {
  if (snapshot.interrupts.length !== drafts.length) {
    return { ok: false, error: 'REVIEW_INCOMPLETE' };
  }
  const responses: ReviewResponse[] = [];
  for (const [interruptIndex, interrupt] of snapshot.interrupts.entries()) {
    const draft = drafts[interruptIndex];
    if (!draft) return { ok: false, error: 'REVIEW_INCOMPLETE' };
    if (!interrupt.hitl) {
      if (draft.kind !== 'generic' || draft.valueSource.trim().length === 0) {
        return { ok: false, error: 'REVIEW_INCOMPLETE' };
      }
      try {
        responses.push({
          interruptId: interrupt.interruptId,
          response: { kind: 'generic', value: JSON.parse(draft.valueSource) as unknown },
        });
      } catch {
        return { ok: false, error: 'REVIEW_JSON_INVALID' };
      }
      continue;
    }
    if (draft.kind !== 'hitl' || draft.decisions.length !== interrupt.hitl.actions.length) {
      return { ok: false, error: 'REVIEW_INCOMPLETE' };
    }
    const decisions: ReviewDecision[] = [];
    for (const [actionIndex, action] of interrupt.hitl.actions.entries()) {
      const decisionDraft = draft.decisions[actionIndex];
      if (!decisionDraft) return { ok: false, error: 'REVIEW_INCOMPLETE' };
      const decision = buildDecision(decisionDraft, action);
      if (typeof decision === 'string') return { ok: false, error: decision };
      decisions.push(decision);
    }
    responses.push({
      interruptId: interrupt.interruptId,
      response: { kind: 'hitl', decisions },
    });
  }
  return { ok: true, value: responses };
}
