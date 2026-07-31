export type ContractSubject =
  'assistant' | 'graph-schema' | 'graph-topology' | 'runtime-info' | 'thread' | 'thread-state';

export interface ContractIssue {
  readonly path: readonly string[];
  readonly code: string;
}

export interface ContractDiagnostic {
  readonly code: 'UPSTREAM_CONTRACT_INVALID';
  readonly subject: ContractSubject;
  readonly issues: readonly ContractIssue[];
}

export type ContractResult<Value> =
  | { readonly ok: true; readonly value: Value }
  | { readonly ok: false; readonly error: ContractDiagnostic };
