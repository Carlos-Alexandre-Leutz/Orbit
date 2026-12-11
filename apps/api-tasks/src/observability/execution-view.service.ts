import { Injectable } from '@nestjs/common';
import { TraceStore } from '../correlation/trace-store';
import { PrismaService } from '../prisma/prisma.service';

export type EntryKind = 'request' | 'step' | 'tool' | 'model';

/** One line of the step-by-step view of an execution. */
export interface ViewEntry {
  at: Date;
  kind: EntryKind;
  title: string;
  outcome?: string;
  durationMs?: number;
  detail: Record<string, unknown>;
}

export interface ExecutionView {
  correlationId: string;
  /** The request that started it, when its trace was kept (it needs MongoDB and expires). */
  request: {
    method: string;
    route: string;
    status: number;
    durationMs: number;
    startedAt: Date;
    error?: string;
  } | null;
  entries: ViewEntry[];
  totals: {
    toolCalls: number;
    modelCalls: number;
    inputTokens: number;
    outputTokens: number;
    costMicroUsd: number;
    modelLatencyMs: number;
  };
}

/**
 * Puts together everything one request left behind, in the order it happened: the request itself, each model
 * call (with tokens, cost and time), each tool call with the agent and the prompt version behind it, and the
 * other steps. The model calls and the tool calls come from the database, so they stay after the trace
 * (kept in MongoDB for 30 days) expires. Nothing here shows a prompt or a person's text: the stores never kept it.
 */
@Injectable()
export class ExecutionViewService {
  constructor(
    private readonly traces: TraceStore,
    private readonly prisma: PrismaService,
  ) {}

  async build(correlationId: string): Promise<ExecutionView | null> {
    const [trace, audit, calls] = await Promise.all([
      this.traces.find(correlationId),
      this.prisma.auditEntry.findMany({
        where: { correlationId },
        orderBy: { occurredAt: 'asc' },
      }),
      this.prisma.llmCall.findMany({
        where: { correlationId },
        orderBy: { createdAt: 'asc' },
      }),
    ]);
    if (!trace && audit.length === 0 && calls.length === 0) return null;

    const entries: ViewEntry[] = [];
    if (trace) {
      entries.push({
        at: trace.startedAt,
        kind: 'request',
        title: `${trace.method} ${trace.route}`.trim(),
        outcome: String(trace.status),
        durationMs: trace.durationMs,
        detail: trace.error ? { error: trace.error } : {},
      });
      // The model calls are listed from the database below, so their copy in the trace is left out.
      for (const step of trace.steps.filter((s) => s.name !== 'llm.call')) {
        entries.push({
          at: step.at,
          kind: 'step',
          title: step.name,
          detail: step.data ?? {},
        });
      }
    }
    for (const entry of audit) {
      entries.push({
        at: entry.occurredAt,
        kind: 'tool',
        title: entry.tool,
        outcome: entry.outcome,
        detail: {
          actorRole: entry.actorRole,
          agent: entry.agent,
          promptVersion: entry.promptVersion,
          model: entry.model,
          approverId: entry.approverId,
          parameters: entry.parameters,
          result: entry.result,
        },
      });
    }
    for (const call of calls) {
      entries.push({
        at: call.createdAt,
        kind: 'model',
        title: `${call.purpose} (${call.model})`,
        outcome: call.outcome,
        durationMs: call.latencyMs,
        detail: {
          inputTokens: call.inputTokens,
          outputTokens: call.outputTokens,
          costMicroUsd: call.costMicroUsd,
          cached: call.cached,
          error: call.error,
        },
      });
    }
    entries.sort((a, b) => a.at.getTime() - b.at.getTime());

    return {
      correlationId,
      request: trace
        ? {
            method: trace.method,
            route: trace.route,
            status: trace.status,
            durationMs: trace.durationMs,
            startedAt: trace.startedAt,
            error: trace.error,
          }
        : null,
      entries,
      totals: {
        toolCalls: audit.length,
        modelCalls: calls.length,
        inputTokens: calls.reduce((s, c) => s + c.inputTokens, 0),
        outputTokens: calls.reduce((s, c) => s + c.outputTokens, 0),
        costMicroUsd: calls.reduce((s, c) => s + c.costMicroUsd, 0),
        modelLatencyMs: calls.reduce((s, c) => s + c.latencyMs, 0),
      },
    };
  }

  /** The latest requests that were kept, with the number of steps each has. */
  async recent(limit = 50) {
    const rows = await this.traces.recent(Math.min(Math.max(limit, 1), 200));
    return rows.map((t) => ({
      correlationId: t.correlationId,
      method: t.method,
      route: t.route,
      status: t.status,
      durationMs: t.durationMs,
      startedAt: t.startedAt,
      steps: t.steps.length,
    }));
  }
}
