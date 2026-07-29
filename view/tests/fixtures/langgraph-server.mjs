import { createServer } from 'node:http';

const port = Number(process.env.FIXTURE_PORT ?? 2124);
const host = process.env.FIXTURE_HOST ?? '127.0.0.1';
const pythonAssistantId = '11111111-1111-4111-8111-111111111111';
const javascriptAssistantId = '44444444-4444-4444-8444-444444444444';
const largeAssistantId = '55555555-5555-4555-8555-555555555555';
let checkpointSequence = 1;
const threadId = '22222222-2222-4222-8222-222222222222';
const historicalThreadId = '66666666-6666-4666-8666-666666666666';
let reviewState;

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

function reviewRequest(mode, variant, stage = 1) {
  if (mode === 'parallel') {
    return [
      { id: 'interrupt-parallel-a', value: { prompt: 'Provide value A' } },
      { id: 'interrupt-parallel-b', value: { prompt: 'Provide value B' } },
    ];
  }
  if (mode === 'generic' || (mode === 'chain' && stage === 2)) {
    return [{ id: `interrupt-${mode}-${String(stage)}`, value: { prompt: 'Provide a value' } }];
  }
  const actions =
    mode === 'multiple'
      ? [
          { name: 'execute_sql', args: { query: 'SELECT 1' }, description: 'Review SQL' },
          { name: 'send_email', args: { to: 'owner@example.com' } },
        ]
      : [
          {
            name:
              mode === 'edit' ? 'update_record' : mode === 'respond' ? 'ask_user' : 'execute_sql',
            args: mode === 'respond' ? { prompt: 'Continue?' } : { query: 'SELECT 1' },
          },
        ];
  const allowed =
    mode === 'edit'
      ? ['edit']
      : mode === 'reject'
        ? ['reject']
        : mode === 'respond'
          ? ['respond']
          : ['approve', 'edit', 'reject'];
  const configs = actions.map((action) => ({
    actionName: action.name,
    allowedDecisions: mode === 'multiple' ? ['approve', 'reject'] : allowed,
  }));
  const value =
    variant === 'javascript'
      ? { actionRequests: actions, reviewConfigs: configs }
      : {
          action_requests: actions.map(({ args, ...action }) => ({ ...action, arguments: args })),
          review_configs: configs.map(({ actionName, allowedDecisions }) => ({
            action_name: actionName,
            allowed_decisions: allowedDecisions,
          })),
        };
  return [{ id: `interrupt-${mode}-${String(stage)}`, value, resumable: true, ns: ['review'] }];
}

function writeReviewStream(response, interrupts, runId) {
  response.writeHead(200, { 'content-type': 'text/event-stream' });
  response.end(
    [
      'id: 1',
      'event: metadata',
      `data: {"run_id":"${runId}"}`,
      '',
      'id: 2',
      'event: events',
      `data: ${JSON.stringify({
        event: 'on_chain_start',
        name: 'review',
        run_id: runId,
        parent_ids: [],
      })}`,
      '',
      ...(interrupts.length
        ? ['id: 3', 'event: updates', `data: ${JSON.stringify({ __interrupt__: interrupts })}`]
        : ['id: 3', 'event: end', 'data: {}']),
      '',
      '',
    ].join('\n'),
  );
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${String(port)}`);
  const prefix = /^\/(javascript|large)(?=\/|$)/u.exec(url.pathname)?.[1];
  const variant = prefix ?? 'python';
  const pathname = prefix ? url.pathname.slice(prefix.length + 1) || '/' : url.pathname;
  const assistantId =
    variant === 'javascript'
      ? javascriptAssistantId
      : variant === 'large'
        ? largeAssistantId
        : pythonAssistantId;
  if (pathname === '/info') {
    return json(response, 200, {
      version: '0.11.2',
      ...(variant === 'javascript'
        ? { langgraph_js_version: '1.0.0' }
        : { langgraph_py_version: '1.2.9' }),
      flags: { assistants: true },
      host: { kind: 'self-hosted' },
    });
  }
  if (pathname === '/openapi.json') {
    const paths = Object.fromEntries(
      [
        ['GET', '/assistants/{assistant_id}/graph'],
        ['GET', '/assistants/{assistant_id}/schemas'],
        ['POST', '/assistants/search'],
        ['POST', '/threads'],
        ['POST', '/threads/search'],
        ['GET', '/threads/{thread_id}/state'],
        ['GET', '/threads/{thread_id}/history'],
        ['POST', '/threads/{thread_id}/state'],
        ['POST', '/threads/{thread_id}/copy'],
        ['POST', '/threads/{thread_id}/commands'],
        ['POST', '/threads/{thread_id}/runs/stream'],
        ['GET', '/threads/{thread_id}/runs/{run_id}/stream'],
        ['POST', '/threads/{thread_id}/runs/{run_id}/cancel'],
      ].map(([method, path]) => [path, { [method.toLowerCase()]: {} }]),
    );
    return json(response, 200, {
      openapi: '3.1.0',
      info: { title: 'Fixture', version: '1' },
      paths,
    });
  }
  if (pathname === '/assistants/search') {
    return json(response, 200, [
      {
        assistant_id: assistantId,
        graph_id:
          variant === 'javascript'
            ? 'support_graph'
            : variant === 'large'
              ? 'large_graph'
              : 'weather_agent',
        config: {},
        created_at: '2026-07-29T00:00:00Z',
        updated_at: '2026-07-29T00:00:00Z',
        metadata: {},
        name:
          variant === 'javascript'
            ? 'Support agent'
            : variant === 'large'
              ? 'Large graph'
              : 'Weather agent',
      },
    ]);
  }
  if (pathname === `/assistants/${assistantId}/graph`) {
    if (variant === 'large') {
      const nodes = Array.from({ length: 1_000 }, (_, index) => ({
        id: `node-${String(index)}`,
        data: { name: `node-${String(index)}` },
      }));
      return json(response, 200, {
        nodes,
        edges: nodes.slice(1).map((node, index) => ({
          source: nodes[index].id,
          target: node.id,
        })),
      });
    }
    if (variant === 'javascript') {
      return json(response, 200, {
        nodes: [{ id: 'router', data: { name: 'router' } }],
        edges: [],
      });
    }
    return json(response, 200, {
      nodes: [
        { id: '__start__', data: { name: '__start__' } },
        { id: 'agent', data: { name: 'agent' } },
        { id: 'tools', type: 'tool', data: { name: 'tools' } },
        { id: '__end__', data: { name: '__end__' } },
      ],
      edges: [
        { source: '__start__', target: 'agent' },
        { source: 'agent', target: 'tools', conditional: true },
        { source: 'tools', target: 'agent' },
        { source: 'agent', target: '__end__', conditional: true },
      ],
    });
  }
  if (pathname === `/assistants/${assistantId}/schemas`) {
    return json(response, 200, {
      graph_id:
        variant === 'javascript'
          ? 'support_graph'
          : variant === 'large'
            ? 'large_graph'
            : 'weather_agent',
      input_schema: {
        ...(variant === 'python'
          ? {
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
            }
          : {}),
        type: 'object',
        required: ['messages'],
        properties: {
          messages:
            variant === 'python'
              ? {
                  type: 'array',
                  title: 'Messages',
                  items: {
                    oneOf: [{ $ref: '#/$defs/HumanMessage' }, { $ref: '#/$defs/AIMessage' }],
                  },
                }
              : { type: 'array', title: 'Messages' },
        },
      },
      output_schema: { type: 'object' },
      state_schema: {
        type: 'object',
        properties: {
          answer: { type: 'string', title: 'Answer' },
          city: { type: 'string', title: 'City' },
        },
      },
      config_schema: {},
      context_schema: null,
    });
  }
  if (pathname === '/threads' && request.method === 'POST') {
    return json(response, 200, { thread_id: threadId });
  }
  if (pathname === '/threads/search' && request.method === 'POST') {
    return json(response, 200, [
      {
        thread_id: threadId,
        created_at: '2026-07-29T00:00:00Z',
        updated_at: '2026-07-29T00:02:00Z',
        metadata: { graph_id: variant === 'javascript' ? 'support_graph' : 'weather_agent' },
        status: 'idle',
      },
      {
        thread_id: historicalThreadId,
        created_at: '2026-07-28T00:00:00Z',
        updated_at: '2026-07-28T00:01:00Z',
        metadata: { graph_id: variant === 'javascript' ? 'support_graph' : 'weather_agent' },
        status: 'idle',
      },
    ]);
  }
  if (pathname.endsWith('/state') && request.method === 'GET') {
    const requestedThreadId = pathname.split('/')[2];
    if (requestedThreadId === historicalThreadId) {
      return json(response, 200, {
        values: {
          messages: [
            { type: 'human', content: 'Historical weather question' },
            {
              type: 'ai',
              content: '',
              tool_calls: [
                {
                  id: 'historical-call',
                  name: 'search',
                  args: { query: 'historical weather' },
                },
              ],
            },
            {
              type: 'tool',
              name: 'search',
              tool_call_id: 'historical-call',
              content: 'Historical tool result',
            },
            { type: 'ai', content: 'Historical assistant response' },
          ],
          answer: 'Historical assistant response',
          city: 'San Francisco',
        },
        next: [],
        tasks: [],
        checkpoint: {
          thread_id: historicalThreadId,
          checkpoint_id: 'checkpoint-historical',
          checkpoint_ns: '',
        },
        parent_checkpoint: null,
        metadata: {},
        created_at: '2026-07-28T00:01:00Z',
        interrupts: [],
      });
    }
    const interrupts = reviewState?.interrupts ?? [];
    return json(response, 200, {
      values: {},
      next: interrupts.length ? ['review'] : [],
      tasks: interrupts.length ? [{ id: 'review-task', name: 'review', interrupts }] : [],
      checkpoint: {
        thread_id: threadId,
        checkpoint_id: reviewState?.checkpointId ?? `checkpoint-${String(checkpointSequence)}`,
        checkpoint_ns: '',
      },
      parent_checkpoint: null,
      metadata: {},
      created_at: '2026-07-29T00:00:01Z',
      interrupts: [],
    });
  }
  if (pathname.endsWith('/history')) {
    const requestedThreadId = pathname.split('/')[2];
    if (requestedThreadId === historicalThreadId) {
      return json(response, 200, [
        {
          values: {
            answer: 'Historical assistant response',
            city: 'San Francisco',
          },
          next: [],
          tasks: [],
          checkpoint: {
            thread_id: historicalThreadId,
            checkpoint_id: 'checkpoint-historical',
            checkpoint_ns: '',
          },
          parent_checkpoint: null,
          metadata: {},
          created_at: '2026-07-28T00:01:00Z',
        },
      ]);
    }
    return json(response, 200, [
      {
        values: { answer: 'sunny' },
        next: [],
        tasks: [
          {
            id: 'agent-task',
            name: 'agent',
            error: null,
            interrupts: [],
            checkpoint: null,
            state: null,
            result: {
              messages: [{ type: 'ai', content: 'Fixture assistant response' }],
            },
          },
        ],
        checkpoint: {
          thread_id: '22222222-2222-4222-8222-222222222222',
          checkpoint_id: `checkpoint-${String(checkpointSequence)}`,
          checkpoint_ns: '',
        },
        parent_checkpoint: null,
        metadata: {},
        created_at: '2026-07-29T00:00:01Z',
      },
    ]);
  }
  if (pathname.endsWith('/state') && request.method === 'POST') {
    checkpointSequence += 1;
    return json(response, 200, {
      checkpoint: { checkpoint_id: `checkpoint-${String(checkpointSequence)}` },
    });
  }
  if (pathname.endsWith('/copy') && request.method === 'POST') {
    return json(response, 200, { thread_id: '33333333-3333-4333-8333-333333333333' });
  }
  if (pathname.endsWith('/cancel') && request.method === 'POST') {
    return json(response, 200, null);
  }
  if (pathname.endsWith('/runs/stream') && request.method === 'POST') {
    let source = '';
    for await (const chunk of request) source += chunk;
    const body = source ? JSON.parse(source) : {};
    if (reviewState && body.command?.resume !== undefined) {
      if (body.checkpoint?.checkpoint_id !== reviewState?.checkpointId) {
        return json(response, 409, { error: 'stale checkpoint' });
      }
      if (reviewState.mode === 'chain' && reviewState.stage === 1) {
        reviewState = {
          ...reviewState,
          stage: 2,
          checkpointId: 'checkpoint-chain-2',
          interrupts: reviewRequest('chain', variant, 2),
        };
        return writeReviewStream(response, reviewState.interrupts, 'run-chain-2');
      }
      reviewState = undefined;
      return writeReviewStream(response, [], 'run-reviewed');
    }
    const inputSource = JSON.stringify(body.input ?? {});
    const mode = [
      'approve',
      'edit',
      'reject',
      'respond',
      'multiple',
      'parallel',
      'generic',
      'chain',
    ].find((candidate) => inputSource.includes(`hitl-${candidate}`));
    if (mode) {
      reviewState = {
        mode,
        stage: 1,
        checkpointId: `checkpoint-${mode}-1`,
        interrupts: reviewRequest(mode, variant),
      };
      return writeReviewStream(response, reviewState.interrupts, `run-${mode}-1`);
    }
    const isStep = body.interrupt_after === '*';
    response.writeHead(200, { 'content-type': 'text/event-stream' });
    response.write(
      [
        'id: 1',
        'event: metadata',
        'data: {"run_id":"run-1"}',
        '',
        'id: 2',
        'event: events',
        `data: ${JSON.stringify({
          event: 'on_chain_start',
          name: '__start__',
          run_id: 'run-1',
          parent_ids: [],
          data: { input: body.input ?? {} },
        })}`,
        '',
        'id: 3',
        'event: events',
        'data: {"event":"on_chain_start","name":"agent","run_id":"run-agent-1","parent_ids":["run-1"],"data":{"input":{"messages":[]}}}',
        '',
        'id: 4',
        'event: events',
        'data: {"event":"on_chat_model_start","name":"ChatOpenAI","run_id":"run-model-1","parent_ids":["run-1","run-agent-1"],"data":{"input":{"messages":[]}}}',
        '',
        '',
      ].join('\n'),
    );
    setTimeout(() => {
      response.end(
        [
          'id: 5',
          'event: events',
          'data: {"event":"on_chat_model_end","name":"ChatOpenAI","run_id":"run-model-1","parent_ids":["run-1","run-agent-1"],"data":{"output":{"generations":[]}}}',
          '',
          'id: 6',
          'event: events',
          'data: {"event":"on_chain_end","name":"agent","run_id":"run-agent-1","parent_ids":["run-1"],"data":{"output":{"next":"tools"}}}',
          '',
          'id: 7',
          'event: events',
          'data: {"event":"on_chain_start","name":"tools","run_id":"run-tools","parent_ids":["run-1"],"data":{"input":{"query":"weather in sf"}}}',
          '',
          'id: 8',
          'event: events',
          'data: {"event":"on_tool_start","name":"search","run_id":"run-search","parent_ids":["run-1","run-tools"],"data":{"input":{"query":"current weather San Francisco"}}}',
          '',
          'id: 9',
          'event: events',
          'data: {"event":"on_tool_end","name":"search","run_id":"run-search","parent_ids":["run-1","run-tools"],"data":{"output":"It is 60 degrees and foggy."}}',
          '',
          'id: 10',
          'event: events',
          'data: {"event":"on_chain_end","name":"tools","run_id":"run-tools","parent_ids":["run-1"],"data":{"output":{"answer":"sunny"}}}',
          '',
          'id: 11',
          'event: events',
          'data: {"event":"on_chain_end","name":"__start__","run_id":"run-1","parent_ids":[],"data":{"output":{"answer":"sunny"}}}',
          '',
          `id: 12`,
          ...(isStep
            ? ['event: updates', 'data: {"__interrupt__":[{"id":"checkpoint-step"}]}']
            : [
                'event: updates',
                'data: {"agent":{"messages":[{"type":"ai","content":"Fixture assistant response"}]}}',
                '',
                'id: 13',
                'event: end',
                'data: {}',
              ]),
          '',
          '',
        ].join('\n'),
      );
    }, 500);
    return;
  }
  json(response, 404, { error: 'not found' });
});

server.listen(port, host, () => {
  process.stdout.write(`fixture-ready:${String(port)}\n`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => server.close());
}
