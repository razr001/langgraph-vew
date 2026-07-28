# Compatibility Matrix / 兼容性矩阵

Validated on Windows 11 on 2026-07-29.

| Variant | Baseline | Verified behavior |
| --- | --- | --- |
| LangGraph Python | API 0.11.2, Python 1.2.9 | Address-bar connection, discovery, graph/schema loading, streamed runs, history, state updates, replay, resume, and fork |
| LangGraph JavaScript | API 0.11.2, JS 1.0.0 fixture | Address-bar connection, discovery, topology/schema parsing, and streamed runs |
| Limited/older server | API 0.8-style fixture | Capability negotiation and explicit disabling of unsupported controls |

`tests/e2e/compatibility.spec.ts` executes the Python and JavaScript protocol
variants through the browser and BFF. The deterministic server is
`tests/fixtures/langgraph-server.mjs`; sanitized contract samples are stored in
`tests/fixtures/langgraph-contracts.json`. Fixtures contain no credentials or
user data.

Python `langgraph dev` is also checked against a live local server, including a
completed streamed run. Docker image builds and `langgraph up` execution are
excluded by project decision. Remote authenticated deployments are
intentionally deferred and are not claimed by this matrix.

浏览器兼容性测试会通过真实 UI 与 BFF 执行 Python、JavaScript 协议变体，并验证发现、
图谱加载和流式运行。另使用本地 `langgraph dev` 服务完成 Python 实际流式运行。
Docker 构建与 `langgraph up` 执行不在当前范围；远程鉴权部署也已明确延期。
