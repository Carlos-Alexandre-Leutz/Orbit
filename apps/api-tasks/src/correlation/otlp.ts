import { createHash } from 'node:crypto';
import { Logger } from '@nestjs/common';
import { ExecutionTrace, TraceStore } from './trace-store';

type Attributes = Record<string, unknown>;

const nanos = (date: Date, plusMs = 0) =>
  String((date.getTime() + plusMs) * 1_000_000);

function attribute(key: string, value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Number.isInteger(value)
      ? { key, value: { intValue: String(value) } }
      : { key, value: { doubleValue: value } };
  }
  if (typeof value === 'boolean') return { key, value: { boolValue: value } };
  return {
    key,
    value: {
      stringValue:
        typeof value === 'string' ? value : (JSON.stringify(value) ?? ''),
    },
  };
}

const attributes = (values: Attributes) =>
  Object.entries(values)
    .filter(([, v]) => v !== undefined && v !== null)
    .map(([k, v]) => attribute(k, v));

const hex = (text: string, length: number) =>
  createHash('sha256').update(text).digest('hex').slice(0, length);

/**
 * One request as an OpenTelemetry trace in the OTLP/HTTP JSON shape: a root span for the request and one child
 * span per recorded step (a tool call, a model call). A step that knows its own duration (`latencyMs`) gets
 * it; the others are instants. The trace id comes from the correlation id, so every system that was given the
 * same `X-Correlation-Id` can be found by it.
 */
export function toOtlp(trace: ExecutionTrace, serviceName: string) {
  const traceId = hex(trace.correlationId, 32);
  const rootId = hex(`${trace.correlationId}:root`, 16);
  const spans = [
    {
      traceId,
      spanId: rootId,
      name: `${trace.method} ${trace.route}`.trim(),
      kind: 2, // SERVER
      startTimeUnixNano: nanos(trace.startedAt),
      endTimeUnixNano: nanos(trace.startedAt, trace.durationMs),
      attributes: attributes({
        'http.request.method': trace.method,
        'http.route': trace.route,
        'http.response.status_code': trace.status,
        'enduser.id': trace.actorId,
        'orbit.correlation_id': trace.correlationId,
      }),
      status: trace.status >= 500 || trace.error ? { code: 2 } : { code: 1 },
    },
    ...trace.steps.map((step, i) => {
      const data = (step.data ?? {}) as Attributes;
      const latency = typeof data.latencyMs === 'number' ? data.latencyMs : 0;
      return {
        traceId,
        spanId: hex(`${trace.correlationId}:${i}`, 16),
        parentSpanId: rootId,
        name: step.name,
        kind: 3, // CLIENT
        startTimeUnixNano: nanos(step.at),
        endTimeUnixNano: nanos(step.at, latency),
        attributes: attributes(
          Object.fromEntries(
            Object.entries(data).map(([k, v]) => [`orbit.${k}`, v]),
          ),
        ),
        status: { code: data.outcome === 'FAILURE' ? 2 : 1 },
      };
    }),
  ];
  return {
    resourceSpans: [
      {
        resource: { attributes: attributes({ 'service.name': serviceName }) },
        scopeSpans: [{ scope: { name: 'orbit' }, spans }],
      },
    ],
  };
}

type Fetcher = typeof fetch;

/**
 * Sends every trace it saves to an OpenTelemetry collector as well (`OTEL_EXPORTER_OTLP_ENDPOINT`, for example
 * `http://localhost:4318`), and keeps the saving to the store it wraps. Sending is not awaited and never fails
 * the request. It speaks OTLP/HTTP JSON by hand, without the OpenTelemetry SDK, and has **never run against a
 * real collector**.
 */
export class OtlpTraceStore extends TraceStore {
  private readonly logger = new Logger(OtlpTraceStore.name);

  constructor(
    private readonly inner: TraceStore,
    private readonly endpoint: string,
    private readonly serviceName = 'orbit-api',
    private readonly http: Fetcher = fetch,
  ) {
    super();
  }

  async save(trace: ExecutionTrace): Promise<void> {
    void this.send(trace);
    await this.inner.save(trace);
  }

  find(correlationId: string) {
    return this.inner.find(correlationId);
  }

  recent(limit: number) {
    return this.inner.recent(limit);
  }

  private async send(trace: ExecutionTrace): Promise<void> {
    try {
      const response = await this.http(
        `${this.endpoint.replace(/\/+$/, '')}/v1/traces`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(toOtlp(trace, this.serviceName)),
          signal: AbortSignal.timeout(3000),
        },
      );
      if (!response.ok) {
        this.logger.warn(`The collector answered ${response.status}`);
      }
    } catch (error) {
      this.logger.warn(`Could not send the trace: ${String(error)}`);
    }
  }
}
