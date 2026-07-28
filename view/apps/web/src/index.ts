import type { DebuggerSessionId } from '@langgraph-view/debugger-core';
import type { SupportedLocale } from '@langgraph-view/i18n';
import type { LangGraphConnectionId } from '@langgraph-view/langgraph-client';
import type { UiContext } from '@langgraph-view/ui';

export interface ApplicationContext extends UiContext {
  connectionId?: LangGraphConnectionId;
  locale: SupportedLocale;
  sessionId?: DebuggerSessionId;
}

export const applicationName = 'langgraph-view';
