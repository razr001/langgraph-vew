// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import type { CapabilitySet } from '@langgraph-view/langgraph-client';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { DebugToolbar } from './debug-toolbar.js';

afterEach(cleanup);

const capabilities = {
  interrupt: { supported: true, evidence: [] },
  resume: { supported: true, evidence: [] },
} as Pick<CapabilitySet, 'interrupt' | 'resume'>;

function renderToolbar(properties: React.ComponentProps<typeof DebugToolbar>) {
  render(
    <I18nextProvider i18n={createI18n()}>
      <DebugToolbar {...properties} />
    </I18nextProvider>,
  );
}

describe('DebugToolbar', () => {
  it('advances exactly one boundary when step is selected', async () => {
    const user = userEvent.setup();
    const onStep = vi.fn();
    renderToolbar({
      capabilities,
      status: 'interrupted',
      onContinue: vi.fn(),
      onPause: vi.fn(),
      onStep,
      onStop: vi.fn(),
    });

    await user.click(screen.getByRole('button', { name: 'Step over' }));

    expect(onStep).toHaveBeenCalledTimes(1);
  });

  it('disables unsupported controls and explains the limitation', () => {
    renderToolbar({
      capabilities: {
        interrupt: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
        resume: { supported: false, reason: 'SEMANTIC_PROBE_REQUIRED' },
      },
      status: 'running',
      onContinue: vi.fn(),
      onPause: vi.fn(),
      onStep: vi.fn(),
      onStop: vi.fn(),
    });

    expect(screen.getByRole('button', { name: 'Pause' })).toBeDisabled();
    expect(
      screen.getByText('This server has not verified interrupt and resume semantics.'),
    ).toBeInTheDocument();
  });
});
