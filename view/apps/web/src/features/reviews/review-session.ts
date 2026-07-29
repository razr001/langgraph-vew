const ACTIVE_SESSION_KEY = 'langgraph-view.active-session';

export interface ActiveReviewSession {
  readonly assistantId: string;
  readonly baseUrl: string;
  readonly threadId: string;
}

function isActiveReviewSession(value: unknown): value is ActiveReviewSession {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.assistantId === 'string' &&
    typeof candidate.baseUrl === 'string' &&
    typeof candidate.threadId === 'string'
  );
}

export function readActiveReviewSession(): ActiveReviewSession | undefined {
  try {
    const source = sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!source) return undefined;
    const value: unknown = JSON.parse(source);
    return isActiveReviewSession(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function saveActiveReviewSession(session: ActiveReviewSession): void {
  sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
}

export function clearActiveReviewSession(): void {
  sessionStorage.removeItem(ACTIVE_SESSION_KEY);
}
