# Compatibility Matrix / 兼容性矩阵

| Variant | Baseline | Coverage | Known limitations |
| --- | --- | --- | --- |
| LangGraph Python | API 0.11.2, Python 1.2.9 | Discovery, schemas, graph, threads, SSE, history, state, replay, fork | Pause/resume controls require negotiated semantic support |
| LangGraph JavaScript | API 0.11.2, JS 1.0.0 | Contract parsing, discovery, topology, limited-capability behavior | Full checkpoint mutation fixture is Python-first |
| Limited/older server | API 0.8-style fixture | Capability negotiation and localized disabled controls | No streaming/debug mutations |

The deterministic fixtures contain no credentials or user data. The executable
fixture is `tests/fixtures/langgraph-server.mjs`; sanitized Python, JavaScript,
and limited contract variants are in `tests/fixtures/langgraph-contracts.json`.

确定性夹具不包含凭据或用户数据。可执行夹具覆盖完整调试流程；JSON
契约夹具覆盖 Python、JavaScript 与能力受限服务器。未通过能力协商的操作始终禁用，
不会静默降级。
