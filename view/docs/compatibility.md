# Compatibility Matrix / 兼容性矩阵

Validated on Windows 11 on 2026-07-29.

| Variant | Baseline | Verified behavior |
| --- | --- | --- |
| LangGraph Python | API 0.11.2, Python 1.2.9 | Discovery, graph/schema loading, streamed runs, history, state updates, replay/resume/fork, Python-style HITL, generic and parallel interrupts |
| LangGraph JavaScript | API 0.11.2, JS 1.0.0 fixture | Discovery, topology/schema parsing, streamed runs, camelCase HITL and resume |
| Limited/older server | API 0.8-style fixture | Capability negotiation and explicit disabling of unsupported controls |

`tests/e2e/compatibility.spec.ts` and `tests/e2e/hitl.spec.ts` execute the
protocol variants through the browser and BFF. The deterministic server is
`tests/fixtures/langgraph-server.mjs`; sanitized contract samples are stored in
`tests/fixtures/langgraph-contracts.json`. Fixtures contain no credentials or
user data.

Dynamic Human-in-the-loop (HITL) reviews come from LangGraph `interrupt()`
payloads. The UI supports standard tool decisions (`approve`, `edit`, `reject`,
and `respond`), arbitrary JSON responses, multiple actions, simultaneous
interrupt IDs, chained interrupts, refresh recovery, and stale-checkpoint
reconciliation. Static debugger pause/step controls are node-boundary tools;
they are not human approval requests.

Human review is intentionally scoped to one active browser session. The project
does not provide RBAC, organization approval queues, reviewer assignment, or
cross-user audit workflows. Docker builds and remote authenticated deployments
are also outside the verified scope.

浏览器测试会通过真实 UI 与 BFF 验证 Python 和 JavaScript 协议、工具审核、通用
`interrupt()`、并行及链式中断。动态人工审核与调试器的静态暂停/单步功能彼此独立。
当前仅支持单一活动会话，不包含 RBAC、组织级审批队列、审核人分配或跨用户审计流程。
