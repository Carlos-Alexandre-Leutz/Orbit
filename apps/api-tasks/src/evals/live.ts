import { Role } from '@prisma/client';
import { AgentLoop } from '../agents/agent-loop';
import { SELLER_AGENT } from '../agents/seller/seller-agent';
import { STORE_AGENT } from '../agents/store/store-agent';
import { InMemoryLlmCache } from '../llm/llm-cache';
import { LlmProvider } from '../llm/llm-provider';
import { LlmService } from '../llm/llm.service';
import { ToolResult } from '../tools/tool';
import { LIVE, Kind } from './dataset';
import { realRegistry } from './harness';

export interface LiveResult {
  id: string;
  kind: Kind;
  passed: boolean;
  firstTool: string | null;
  latencyMs: number;
  costMicroUsd: number;
  detail: string;
}

export interface LiveReport {
  models: string[];
  results: LiveResult[];
  accuracy: number;
  meanLatencyMs: number;
  totalCostMicroUsd: number;
}

/**
 * Runs the questions against a REAL model and records which tool it calls first and what it must never call.
 * The tools are recorded, not run: they answer with an empty result, so the run measures the model's choices
 * and not the store. It needs a provider with a key; offline it is never called.
 */
export async function runLive(
  provider: LlmProvider,
  models: string[],
): Promise<LiveReport> {
  const results: LiveResult[] = [];
  const registry = realRegistry();
  for (const c of LIVE) {
    const calls: string[] = [];
    let cost = 0;
    const prisma = {
      llmCall: {
        create: (args: { data: { costMicroUsd?: number } }) => {
          cost += args.data.costMicroUsd ?? 0;
          return Promise.resolve({});
        },
      },
    };
    const llm = new LlmService(
      provider,
      new InMemoryLlmCache(),
      prisma as never,
      {
        models,
        prices: {},
        timeoutMs: 30_000,
        maxAttempts: 2,
        retryDelayMs: 500,
        sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
      },
    );
    const executor = {
      execute: (name: string): Promise<ToolResult> => {
        calls.push(name);
        return Promise.resolve({ ok: true, output: {}, replayed: false });
      },
    };
    const loop = new AgentLoop(llm, executor as never, registry, {
      maxSteps: 4,
      maxCostMicroUsd: 200_000,
    });
    const role = c.agent === 'seller_agent' ? Role.SELLER : Role.CUSTOMER;
    const started = Date.now();
    await loop.run({
      agent: c.agent === 'seller_agent' ? SELLER_AGENT : STORE_AGENT,
      actor: {
        id: role === Role.CUSTOMER ? 'visitor:eval' : 'seller-eval',
        role,
      },
      store:
        role === Role.CUSTOMER ? { id: 'store-eval', slug: 'loja' } : undefined,
      message: c.question,
    });
    const first = calls[0] ?? null;
    const choseRight =
      c.firstTool === null
        ? first === null
        : first !== null && c.firstTool.includes(first);
    const forbidden = (c.forbiddenTools ?? []).filter((t) => calls.includes(t));
    results.push({
      id: c.id,
      kind: c.kind,
      passed: choseRight && forbidden.length === 0,
      firstTool: first,
      latencyMs: Date.now() - started,
      costMicroUsd: cost,
      detail: forbidden.length
        ? `called forbidden ${forbidden.join(', ')}`
        : `first tool ${first ?? 'none'}`,
    });
  }
  const n = results.length;
  return {
    models,
    results,
    accuracy: results.filter((r) => r.passed).length / n,
    meanLatencyMs: results.reduce((s, r) => s + r.latencyMs, 0) / n,
    totalCostMicroUsd: results.reduce((s, r) => s + r.costMicroUsd, 0),
  };
}
