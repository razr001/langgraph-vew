import type { CapabilitySet } from './capabilities.js';
import type {
  Assistant,
  GraphSchema,
  GraphTopology,
  RuntimeInfo,
  ThreadState,
} from './contracts.js';

export interface AdapterInspection {
  readonly runtime: RuntimeInfo;
  readonly capabilities: CapabilitySet;
}

export interface LangGraphAdapter {
  inspect(): Promise<AdapterInspection>;
  listAssistants(): Promise<readonly Assistant[]>;
  getGraphTopology(assistantId: string): Promise<GraphTopology>;
  getGraphSchema(assistantId: string): Promise<GraphSchema>;
  getThreadState(threadId: string, checkpointId?: string): Promise<ThreadState>;
}
