import { createServer } from 'node:http';

const port = Number(process.env.FIXTURE_PORT ?? 2124);
const host = process.env.FIXTURE_HOST ?? '127.0.0.1';
const assistantId = '11111111-1111-4111-8111-111111111111';
let checkpointSequence = 1;

function json(response, status, body) {
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', `http://127.0.0.1:${String(port)}`);
  if (url.pathname === '/info') {
    return json(response, 200, {
      version: '0.11.2',
      langgraph_py_version: '1.2.9',
      flags: { assistants: true },
      host: { kind: 'self-hosted' },
    });
  }
  if (url.pathname === '/openapi.json') {
    const paths = Object.fromEntries(
      [
        ['GET', '/assistants/{assistant_id}/graph'],
        ['GET', '/assistants/{assistant_id}/schemas'],
        ['POST', '/assistants/search'],
        ['POST', '/threads'],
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
  if (url.pathname === '/assistants/search') {
    return json(response, 200, [
      {
        assistant_id: assistantId,
        graph_id: 'weather_agent',
        config: {},
        created_at: '2026-07-29T00:00:00Z',
        updated_at: '2026-07-29T00:00:00Z',
        metadata: {},
        name: 'Weather agent',
      },
    ]);
  }
  if (url.pathname === `/assistants/${assistantId}/graph`) {
    return json(response, 200, {
      nodes: [
        { id: '__start__', data: { name: '__start__' } },
        { id: 'agent', data: { name: 'agent' } },
        { id: '__end__', data: { name: '__end__' } },
      ],
      edges: [
        { source: '__start__', target: 'agent' },
        { source: 'agent', target: '__end__' },
      ],
    });
  }
  if (url.pathname === `/assistants/${assistantId}/schemas`) {
    return json(response, 200, {
      graph_id: 'weather_agent',
      input_schema: {
        type: 'object',
        required: ['messages'],
        properties: {
          messages: { type: 'array', title: 'Messages' },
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
  if (url.pathname === '/threads' && request.method === 'POST') {
    return json(response, 200, { thread_id: '22222222-2222-4222-8222-222222222222' });
  }
  if (url.pathname.endsWith('/history')) {
    return json(response, 200, [
      {
        values: { answer: 'sunny' },
        next: [],
        tasks: [],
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
  if (url.pathname.endsWith('/state') && request.method === 'POST') {
    checkpointSequence += 1;
    return json(response, 200, {
      checkpoint: { checkpoint_id: `checkpoint-${String(checkpointSequence)}` },
    });
  }
  if (url.pathname.endsWith('/copy') && request.method === 'POST') {
    return json(response, 200, { thread_id: '33333333-3333-4333-8333-333333333333' });
  }
  if (url.pathname.endsWith('/cancel') && request.method === 'POST') {
    return json(response, 200, null);
  }
  if (url.pathname.endsWith('/runs/stream') && request.method === 'POST') {
    let source = '';
    for await (const chunk of request) source += chunk;
    const body = source ? JSON.parse(source) : {};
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
        'data: {"event":"on_chain_start","name":"agent","data":{"input":{"city":"Shanghai"}}}',
        '',
        '',
      ].join('\n'),
    );
    setTimeout(() => {
      response.end(
        [
          'id: 3',
          'event: events',
          'data: {"event":"on_chain_end","name":"agent","data":{"output":{"answer":"sunny"}}}',
          '',
          `id: 4`,
          ...(isStep
            ? ['event: updates', 'data: {"__interrupt__":[{"id":"checkpoint-step"}]}']
            : ['event: end', 'data: {}']),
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
