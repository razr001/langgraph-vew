# Performance Evidence / 性能证据

Representative environment: Windows 11, Node.js 24, Chromium 145, measured
2026-07-29.

- `tests/e2e/performance.spec.ts` loads a 1,000-node/999-edge graph through the
  browser and BFF. Connection plus initial rendering must finish within 2.5
  seconds, and graph search within 500 milliseconds.
- Large graphs enable visible-element rendering and skip expensive automatic
  fit and minimap rendering above bounded thresholds.
- The deterministic layout unit test retains a 100 millisecond CPU budget.
- Timeline and checkpoint DOM windows are bounded to 250 and 200 records.
  Payload previews bound depth, collection size, and rendered characters.
- Browser journeys cover the complete critical flow in English and Chinese:
  connect, inspect, submit, pause, step, continue, update state, replay, resume,
  and fork.

这些预算是持续集成中的回归门槛，不代表所有硬件上的绝对性能保证。大图只渲染可见元素，
并在超过阈值时关闭自动适配和缩略图，以保持交互响应。
