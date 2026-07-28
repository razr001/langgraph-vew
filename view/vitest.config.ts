import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    exclude: ['**/dist/**', '**/node_modules/**', 'tests/e2e/**'],
    coverage: {
      exclude: ['**/*.d.ts', '**/*.test.{ts,tsx}', 'packages/ui/src/components/ui/**'],
      include: [
        'packages/debugger-core/src/**/*.{ts,tsx}',
        'packages/langgraph-client/src/**/*.{ts,tsx}',
      ],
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
