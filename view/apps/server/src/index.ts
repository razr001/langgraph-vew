import type { DebuggerSessionId } from '@langgraph-view/debugger-core';
import type { LangGraphConnectionId } from '@langgraph-view/langgraph-client';

export interface ServiceContext {
  connectionId: LangGraphConnectionId;
  sessionId?: DebuggerSessionId;
}

export const serviceName = 'langgraph-view-server';
