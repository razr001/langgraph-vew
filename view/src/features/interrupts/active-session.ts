const ACTIVE_SESSION_KEY = 'langgraph-view.active-session';

export interface ActiveSession {
  readonly assistantId: string;
  readonly baseUrl: string;
  readonly threadId: string;
}

function isActiveSession(value: unknown): value is ActiveSession {
  if (typeof value !== 'object' || value === null) return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.assistantId === 'string' &&
    typeof candidate.baseUrl === 'string' &&
    typeof candidate.threadId === 'string'
  );
}

export function readActiveSession(): ActiveSession | undefined {
  try {
    const source = sessionStorage.getItem(ACTIVE_SESSION_KEY);
    if (!source) return undefined;
    const value: unknown = JSON.parse(source);
    return isActiveSession(value) ? value : undefined;
  } catch {
    return undefined;
  }
}

export function saveActiveSession(session: ActiveSession): void {
  sessionStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
}

export function clearActiveSession(): void {
  sessionStorage.removeItem(ACTIVE_SESSION_KEY);
}
