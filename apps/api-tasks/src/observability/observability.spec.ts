import 'reflect-metadata';
import { OtlpTraceStore, toOtlp } from '../correlation/otlp';
import { InMemoryTraceStore, ExecutionTrace } from '../correlation/trace-store';
import { createTraceStore } from '../correlation/correlation.module';
import { ExecutionViewService } from './execution-view.service';

const started = new Date('2026-12-01T12:00:00.000Z');
const at = (ms: number) => new Date(started.getTime() + ms);

const trace = (over: Partial<ExecutionTrace> = {}): ExecutionTrace => ({
  correlationId: 'corr-abc-12345',
  method: 'POST',
  route: '/seller/chat',
  status: 201,
  durationMs: 900,
  startedAt: started,
  actorId: 'u1',
  steps: [
    {
      name: 'llm.call',
      at: at(100),
      data: { purpose: 'seller_agent', latencyMs: 400 },
    },
    { name: 'cache.miss', at: at(120), data: { key: 'k' } },
  ],
  ...over,
});

describe('toOtlp', () => {
  it('makes a root span for the request and a child span for each step', () => {
    const out = toOtlp(trace(), 'orbit-api');
    const [resource] = out.resourceSpans;
    const spans = resource.scopeSpans[0].spans;
    expect(spans).toHaveLength(3);
    const [root, first, second] = spans as Record<string, unknown>[];
    expect(root.name).toBe('POST /seller/chat');
    expect(root.parentSpanId).toBeUndefined();
    expect(first.parentSpanId).toBe(root.spanId);
    expect(new Set(spans.map((s) => s.traceId)).size).toBe(1);
    expect(root.traceId as string).toHaveLength(32);
    expect(root.spanId as string).toHaveLength(16);
    // The step that knows its latency gets it as its length; the other is an instant.
    expect(
      Number(first.endTimeUnixNano) - Number(first.startTimeUnixNano),
    ).toBe(400 * 1_000_000);
    expect(second.endTimeUnixNano).toBe(second.startTimeUnixNano);
    expect(resource.resource.attributes[0]).toEqual({
      key: 'service.name',
      value: { stringValue: 'orbit-api' },
    });
  });

  it('marks a failed request or a failed step as an error and keeps the ids stable', () => {
    const failed = toOtlp(trace({ status: 500 }), 'x').resourceSpans[0]
      .scopeSpans[0].spans;
    expect(failed[0].status).toEqual({ code: 2 });
    expect(JSON.stringify(toOtlp(trace(), 'x'))).toBe(
      JSON.stringify(toOtlp(trace(), 'x')),
    );
  });
});

describe('OtlpTraceStore', () => {
  it('keeps the trace and sends a copy to the collector, which can fail without harm', async () => {
    const inner = new InMemoryTraceStore();
    const http = jest
      .fn()
      .mockResolvedValue(new Response('{}', { status: 200 }));
    const store = new OtlpTraceStore(
      inner,
      'http://collector:4318/',
      'orbit-api',
      http as never,
    );
    await store.save(trace());
    expect(inner.traces).toHaveLength(1);
    await new Promise((r) => setImmediate(r));
    expect(http.mock.calls[0]![0]).toBe('http://collector:4318/v1/traces');
    http.mockRejectedValue(new Error('ECONNREFUSED'));
    await expect(
      store.save(trace({ correlationId: 'corr-other-123' })),
    ).resolves.toBeUndefined();
    expect(inner.traces).toHaveLength(2);
    expect(await store.find('corr-abc-12345')).not.toBeNull();
  });

  it('is only added when OTEL_EXPORTER_OTLP_ENDPOINT is set', () => {
    expect(createTraceStore({})).not.toBeInstanceOf(OtlpTraceStore);
    expect(
      createTraceStore({ OTEL_EXPORTER_OTLP_ENDPOINT: 'http://c:4318' }),
    ).toBeInstanceOf(OtlpTraceStore);
  });
});

function view(
  traces: InMemoryTraceStore,
  audit: unknown[] = [],
  calls: unknown[] = [],
) {
  const prisma = {
    auditEntry: { findMany: jest.fn().mockResolvedValue(audit) },
    llmCall: { findMany: jest.fn().mockResolvedValue(calls) },
  };
  return { prisma, service: new ExecutionViewService(traces, prisma as never) };
}

describe('ExecutionViewService', () => {
  const audit = [
    {
      occurredAt: at(300),
      tool: 'seller.list_orders',
      outcome: 'SUCCESS',
      actorRole: 'SELLER',
      agent: 'seller_agent',
      promptVersion: 'seller-agent-v1',
      model: 'gemini-test',
      approverId: null,
      parameters: { status: 'PAID' },
      result: { total: 3 },
    },
  ];
  const calls = [
    {
      createdAt: at(500),
      purpose: 'seller_agent',
      model: 'gemini-test',
      outcome: 'SUCCESS',
      latencyMs: 380,
      inputTokens: 900,
      outputTokens: 40,
      costMicroUsd: 120,
      cached: false,
      error: null,
    },
    {
      createdAt: at(50),
      purpose: 'seller_agent',
      model: 'gemini-test',
      outcome: 'SUCCESS',
      latencyMs: 410,
      inputTokens: 700,
      outputTokens: 30,
      costMicroUsd: 80,
      cached: false,
      error: null,
    },
  ];

  it('lists the request, the steps, the tool calls and the model calls in the order they happened', async () => {
    const traces = new InMemoryTraceStore();
    await traces.save(trace());
    const { service, prisma } = view(traces, audit, calls);
    const out = (await service.build('corr-abc-12345'))!;
    expect(prisma.auditEntry.findMany.mock.calls[0][0].where).toEqual({
      correlationId: 'corr-abc-12345',
    });
    expect(out.entries.map((e) => [e.kind, e.title])).toEqual([
      ['request', 'POST /seller/chat'],
      ['model', 'seller_agent (gemini-test)'],
      ['step', 'cache.miss'],
      ['tool', 'seller.list_orders'],
      ['model', 'seller_agent (gemini-test)'],
    ]);
    expect(out.entries.find((e) => e.kind === 'tool')!.detail).toMatchObject({
      agent: 'seller_agent',
      promptVersion: 'seller-agent-v1',
    });
  });

  it('does not list a model call twice: the copy in the trace is left out', async () => {
    const traces = new InMemoryTraceStore();
    await traces.save(trace());
    const out = (await view(traces, audit, calls).service.build(
      'corr-abc-12345',
    ))!;
    expect(out.entries.filter((e) => e.kind === 'model')).toHaveLength(2);
    expect(out.entries.some((e) => e.title === 'llm.call')).toBe(false);
  });

  it('adds up the tokens, the cost and the time of the model calls', async () => {
    const traces = new InMemoryTraceStore();
    await traces.save(trace());
    const { totals } = (await view(traces, audit, calls).service.build(
      'corr-abc-12345',
    ))!;
    expect(totals).toEqual({
      toolCalls: 1,
      modelCalls: 2,
      inputTokens: 1600,
      outputTokens: 70,
      costMicroUsd: 200,
      modelLatencyMs: 790,
    });
  });

  it('still shows the tool and model calls after the trace expired, and nothing for an unknown id', async () => {
    const empty = new InMemoryTraceStore();
    const kept = (await view(empty, audit, calls).service.build('gone'))!;
    expect(kept.request).toBeNull();
    expect(kept.entries.map((e) => e.kind)).toEqual(['model', 'tool', 'model']);
    expect(await view(empty).service.build('unknown')).toBeNull();
  });

  it('lists the latest traces with their number of steps', async () => {
    const traces = new InMemoryTraceStore();
    await traces.save(
      trace({ correlationId: 'old-0000001', startedAt: at(-5000) }),
    );
    await traces.save(trace());
    const list = await view(traces).service.recent(10);
    expect(list.map((t) => t.correlationId)).toEqual([
      'corr-abc-12345',
      'old-0000001',
    ]);
    expect(list[0].steps).toBe(2);
  });
});
