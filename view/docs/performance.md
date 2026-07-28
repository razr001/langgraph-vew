# Performance and Accessibility Evidence

Representative machine: Windows 11, Node.js 24, Chromium 145, measured
2026-07-29.

- The deterministic 1,000-node layout test has a 100 ms CPU budget and passes
  in the full Vitest suite.
- The browser bundle is split at the graph canvas; the main production chunk
  remains below 500 kB uncompressed.
- Timeline and checkpoint DOM windows are bounded to 250 and 200 records.
  Payload previews bound depth, collection size, and rendered characters.
- Playwright verifies keyboard focus, English/Chinese parity, and
  `prefers-reduced-motion`. Dialogs receive initial focus, expose accessible
  names, and close with Escape.

These budgets are regression gates, not guarantees for arbitrary hardware.
