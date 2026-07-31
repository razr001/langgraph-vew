import { fileURLToPath } from 'node:url';

import { defineConfig } from 'vitest/config';

const srcDir = fileURLToPath(new URL('./src', import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      '@': srcDir,
    },
  },
  test: {
    exclude: ['**/dist/**', '**/node_modules/**', 'tests/e2e/**'],
    coverage: {
      exclude: ['**/*.d.ts', '**/*.test.{ts,tsx}', 'src/components/ui/**'],
      include: ['src/lib/debugger/**/*.{ts,tsx}', 'src/lib/langgraph-client/**/*.{ts,tsx}'],
      provider: 'v8',
      reporter: ['text', 'json-summary'],
      thresholds: {
        branches: 90,
        functions: 90,
        lines: 90,
        statements: 90,
      },
    },
    passWithNoTests: true,
  },
});
