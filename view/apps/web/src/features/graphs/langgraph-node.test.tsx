// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ReactFlowProvider, type NodeProps } from '@xyflow/react';

import {
  LangGraphNode,
  type LangGraphNodeData,
  type LangGraphNodeModel,
} from './langgraph-node.js';

afterEach(cleanup);

class ResizeObserverMock {
  observe() {
    /* no-op */
  }
  unobserve() {
    /* no-op */
  }
  disconnect() {
    /* no-op */
  }
}
vi.stubGlobal('ResizeObserver', ResizeObserverMock);
vi.stubGlobal('IntersectionObserver', ResizeObserverMock);

function renderNode(data: Partial<LangGraphNodeData>) {
  const nodeProps = {
    data: { label: 'agent', variant: 'agent', ...data },
    id: 'agent',
    selected: false,
  } as unknown as NodeProps<LangGraphNodeModel>;
  return render(
    <I18nextProvider i18n={createI18n()}>
      <ReactFlowProvider>
        <LangGraphNode {...nodeProps} />
      </ReactFlowProvider>
    </I18nextProvider>,
  );
}

describe('LangGraphNode breakpoint toggle', () => {
  it('renders a breakpoint toggle when interrupts are supported', () => {
    renderNode({ canBreakpoint: true, onToggleBreakpoint: vi.fn() });
    expect(screen.getByRole('button', { name: 'Toggle breakpoint' })).toBeInTheDocument();
  });

  it('hides the breakpoint toggle when the server cannot interrupt', () => {
    renderNode({ canBreakpoint: false, onToggleBreakpoint: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Toggle breakpoint' })).not.toBeInTheDocument();
  });

  it('hides the breakpoint toggle for terminal nodes', () => {
    renderNode({ variant: 'terminal', canBreakpoint: true, onToggleBreakpoint: vi.fn() });
    expect(screen.queryByRole('button', { name: 'Toggle breakpoint' })).not.toBeInTheDocument();
  });

  it('marks the toggle as active when a breakpoint is already set', () => {
    renderNode({ breakpoint: 'both', canBreakpoint: true, onToggleBreakpoint: vi.fn() });
    const toggle = screen.getByRole('button', { name: 'Toggle breakpoint' });
    expect(toggle).toHaveClass('is-active');
  });

  it('requests a before breakpoint and closes the menu on click', async () => {
    const user = userEvent.setup();
    const onToggleBreakpoint = vi.fn();
    renderNode({ canBreakpoint: true, onToggleBreakpoint });

    await user.click(screen.getByRole('button', { name: 'Toggle breakpoint' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Break before' }));

    expect(onToggleBreakpoint).toHaveBeenCalledWith('agent', 'before');
    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('promotes a before breakpoint to both when after is added', async () => {
    const user = userEvent.setup();
    const onToggleBreakpoint = vi.fn();
    renderNode({ breakpoint: 'before', canBreakpoint: true, onToggleBreakpoint });

    await user.click(screen.getByRole('button', { name: 'Toggle breakpoint' }));
    await user.click(screen.getByRole('menuitemcheckbox', { name: 'Break after' }));

    expect(onToggleBreakpoint).toHaveBeenCalledWith('agent', 'both');
  });

  it('clears the breakpoint from the clear action', async () => {
    const user = userEvent.setup();
    const onToggleBreakpoint = vi.fn();
    renderNode({ breakpoint: 'before', canBreakpoint: true, onToggleBreakpoint });

    await user.click(screen.getByRole('button', { name: 'Toggle breakpoint' }));
    await user.click(screen.getByRole('button', { name: 'Clear breakpoint' }));

    expect(onToggleBreakpoint).toHaveBeenCalledWith('agent', 'clear');
  });

  it('closes the menu when clicking outside the node', async () => {
    const user = userEvent.setup();
    renderNode({ canBreakpoint: true, onToggleBreakpoint: vi.fn() });

    await user.click(screen.getByRole('button', { name: 'Toggle breakpoint' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.click(document.body);

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });

  it('closes the menu on Escape', async () => {
    const user = userEvent.setup();
    renderNode({ canBreakpoint: true, onToggleBreakpoint: vi.fn() });

    await user.click(screen.getByRole('button', { name: 'Toggle breakpoint' }));
    expect(screen.getByRole('menu')).toBeInTheDocument();

    await user.keyboard('{Escape}');

    expect(screen.queryByRole('menu')).not.toBeInTheDocument();
  });
});
