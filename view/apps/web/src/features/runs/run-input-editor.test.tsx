// @vitest-environment jsdom

import '@testing-library/jest-dom/vitest';

import { createI18n } from '@langgraph-view/i18n';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { RunInputEditor } from './run-input-editor.js';
import { createInitialRunInput, createRunInputModel } from './run-input-schema.js';

afterEach(cleanup);

function renderEditor(onSubmit: (value: Readonly<Record<string, unknown>>) => void) {
  return render(
    <I18nextProvider i18n={createI18n()}>
      <RunInputEditor
        inputSchema={{
          type: 'object',
          required: ['messages'],
          properties: {
            messages: { type: 'array' },
            city: { type: 'string', title: 'City' },
          },
        }}
        onSubmit={onSubmit}
        stateSchema={{
          type: 'object',
          properties: {
            city: { type: 'string', title: 'Ignored state title' },
            temperature: { type: 'number', title: 'Temperature' },
            urgent: { type: 'boolean', title: 'Urgent' },
            context: { type: 'object', title: 'Context' },
          },
        }}
      />
    </I18nextProvider>,
  );
}

describe('RunInputEditor', () => {
  it('accepts the role/content shorthand used by LangGraph message inputs', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    render(
      <I18nextProvider i18n={createI18n()}>
        <RunInputEditor
          inputSchema={{
            $defs: {
              HumanMessage: {
                type: 'object',
                required: ['content'],
                properties: {
                  content: { type: 'string' },
                  type: { const: 'human', default: 'human', type: 'string' },
                },
              },
              AIMessage: {
                type: 'object',
                required: ['content'],
                properties: {
                  content: { type: 'string' },
                  type: { const: 'ai', default: 'ai', type: 'string' },
                },
              },
            },
            type: 'object',
            properties: {
              messages: {
                type: 'array',
                items: {
                  oneOf: [{ $ref: '#/$defs/HumanMessage' }, { $ref: '#/$defs/AIMessage' }],
                },
              },
            },
          }}
          onSubmit={onSubmit}
        />
      </I18nextProvider>,
    );

    await user.click(screen.getByRole('button', { name: /messages.*Optional/i }));
    await user.type(screen.getByRole('textbox', { name: 'Message 1 content' }), 'Hello agent');
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledWith({
      messages: [{ role: 'user', content: 'Hello agent' }],
    });
  });

  it('places input fields before state-only fields while preserving input definitions', () => {
    const model = createRunInputModel(
      {
        type: 'object',
        properties: {
          messages: { type: 'array' },
          city: { type: 'string', title: 'Input city' },
        },
      },
      {
        type: 'object',
        properties: {
          answer: { type: 'string' },
          city: { type: 'string', title: 'State city' },
        },
      },
    );

    expect(model.fields.map((field) => [field.key, field.label])).toEqual([
      ['messages', 'messages'],
      ['city', 'Input city'],
      ['answer', 'answer'],
    ]);
  });

  it('normalizes field presentation kinds and leaves untouched optional values absent', () => {
    const model = createRunInputModel(
      {
        type: 'object',
        properties: {
          title: { type: ['null', 'string'] },
          count: { type: 'integer' },
          approved: { type: 'boolean' },
          outline: {},
          sections: { type: 'array' },
          mode: { enum: ['draft', 'final'], type: 'string' },
        },
      },
      undefined,
    );

    expect(model.fields.map((field) => [field.key, field.kind])).toEqual([
      ['title', 'text'],
      ['count', 'number'],
      ['approved', 'boolean'],
      ['outline', 'structured'],
      ['sections', 'structured'],
      ['mode', 'enum'],
    ]);
    expect(createRunInputModel(undefined, undefined).fields).toEqual([]);
    expect(createInitialRunInput(model)).not.toHaveProperty('approved');
  });

  it('resolves local schema references for field presentation', () => {
    const model = createRunInputModel(
      {
        type: 'object',
        definitions: {
          Approval: { type: 'boolean', title: 'Approved' },
        },
        properties: {
          approved: { $ref: '#/definitions/Approval' },
        },
      },
      undefined,
    );

    expect(model.fields).toMatchObject([
      {
        key: 'approved',
        kind: 'boolean',
        label: 'Approved',
        required: false,
      },
    ]);
  });

  it('submits messages with typed input and state-only fields', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderEditor(onSubmit);

    await user.click(screen.getByRole('button', { name: /messages.*Required/i }));
    await user.type(screen.getByRole('textbox', { name: 'Message 1 content' }), 'Hello agent');
    await user.click(screen.getByRole('button', { name: /City.*Optional/ }));
    await user.type(screen.getByRole('textbox', { name: 'City' }), 'Shanghai');
    await user.click(screen.getByRole('button', { name: /Temperature.*Optional/ }));
    await user.type(screen.getByRole('spinbutton', { name: 'Temperature' }), '24.5');
    await user.click(screen.getByRole('button', { name: /Urgent.*Optional/ }));
    await user.click(screen.getByRole('checkbox', { name: 'Urgent' }));
    await user.click(screen.getByRole('button', { name: /Context.*Optional/ }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Context' }), {
      target: { value: '{"source":"studio"}' },
    });
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledWith({
      messages: [{ role: 'user', content: 'Hello agent' }],
      city: 'Shanghai',
      temperature: 24.5,
      urgent: true,
      context: { source: 'studio' },
    });
  });

  it('renders compact typed rows and expands one field editor at a time', async () => {
    const user = userEvent.setup();
    renderEditor(vi.fn());

    const cityRow = screen.getByRole('button', { name: /City.*Optional/ });
    const temperatureRow = screen.getByRole('button', { name: /Temperature.*Optional/ });
    expect(cityRow).toHaveAttribute('aria-expanded', 'false');
    expect(cityRow).toHaveClass('min-h-11', 'gap-2', 'px-3', 'py-2');
    expect(screen.queryByRole('textbox', { name: 'City' })).not.toBeInTheDocument();
    expect(cityRow.querySelector('[data-field-kind="text"]')).toHaveClass('size-4');
    expect(temperatureRow.querySelector('[data-field-kind="number"]')).toBeInTheDocument();
    expect(cityRow.querySelector('span:last-of-type')).toHaveClass('px-1.5', 'py-0.5');

    await user.click(cityRow);
    await user.type(screen.getByRole('textbox', { name: 'City' }), 'Shanghai');
    expect(cityRow).toHaveAttribute('aria-expanded', 'true');

    await user.click(temperatureRow);
    expect(cityRow).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByRole('textbox', { name: 'City' })).not.toBeInTheDocument();
    expect(screen.getByRole('spinbutton', { name: 'Temperature' })).toBeInTheDocument();

    await user.click(cityRow);
    expect(screen.getByRole('textbox', { name: 'City' })).toHaveValue('Shanghai');
  });

  it('supports editing the complete payload in raw JSON mode', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderEditor(onSubmit);

    await user.click(screen.getByRole('button', { name: 'View raw JSON' }));
    const rawInput = screen.getByRole('textbox', { name: 'Graph input (JSON)' });
    fireEvent.change(rawInput, {
      target: {
        value: '{"messages":[{"role":"user","content":"Raw hello"}],"urgent":true}',
      },
    });
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledWith({
      messages: [{ role: 'user', content: 'Raw hello' }],
      urgent: true,
    });
  });

  it('round-trips edits between compact fields and raw JSON without losing values', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderEditor(onSubmit);

    await user.click(screen.getByRole('button', { name: /City.*Optional/ }));
    await user.type(screen.getByRole('textbox', { name: 'City' }), 'Shanghai');
    await user.click(screen.getByRole('button', { name: 'View raw JSON' }));

    const rawInput = screen.getByRole('textbox', { name: 'Graph input (JSON)' });
    expect((rawInput as HTMLTextAreaElement).value).toContain('"city": "Shanghai"');
    fireEvent.change(rawInput, {
      target: {
        value: '{"messages":[{"role":"user","content":"Hello"}],"city":"Shanghai","urgent":true}',
      },
    });

    await user.click(screen.getByRole('button', { name: 'View form' }));
    await user.click(screen.getByRole('button', { name: /Urgent.*Optional/ }));
    expect(screen.getByRole('checkbox', { name: 'Urgent' })).toBeChecked();
    await user.click(screen.getByRole('button', { name: 'Submit' }));

    expect(onSubmit).toHaveBeenCalledWith({
      messages: [{ role: 'user', content: 'Hello' }],
      city: 'Shanghai',
      urgent: true,
    });
  });

  it('keeps invalid raw JSON in raw mode and blocks submission', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    renderEditor(onSubmit);

    await user.click(screen.getByRole('button', { name: 'View raw JSON' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Graph input (JSON)' }), {
      target: { value: '{"messages":' },
    });
    await user.click(screen.getByRole('button', { name: 'View form' }));

    expect(screen.getByRole('alert')).toHaveTextContent('Review the fields and enter valid input.');
    expect(screen.getByRole('textbox', { name: 'Graph input (JSON)' })).toHaveValue('{"messages":');
    await user.click(screen.getByRole('button', { name: 'Submit' }));
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('keeps the stop action disabled until a run is active and invokes onStop on click', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn();
    const onStop = vi.fn();
    const { rerender } = render(
      <I18nextProvider i18n={createI18n()}>
        <RunInputEditor
          inputSchema={{ type: 'object', properties: { messages: { type: 'array' } } }}
          onSubmit={onSubmit}
          onStop={onStop}
        />
      </I18nextProvider>,
    );

    const stop = screen.getByRole('button', { name: 'Stop' });
    expect(stop).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Submit' })).toBeEnabled();

    rerender(
      <I18nextProvider i18n={createI18n()}>
        <RunInputEditor
          inputSchema={{ type: 'object', properties: { messages: { type: 'array' } } }}
          onSubmit={onSubmit}
          onStop={onStop}
          running
        />
      </I18nextProvider>,
    );

    const stopRunning = screen.getByRole('button', { name: 'Stop' });
    expect(stopRunning).toBeEnabled();
    await user.click(stopRunning);
    expect(onStop).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
