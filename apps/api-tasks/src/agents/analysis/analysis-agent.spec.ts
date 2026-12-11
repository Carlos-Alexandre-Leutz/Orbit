import 'reflect-metadata';
import { Role } from '@prisma/client';
import { FakeLlmProvider } from '../../llm/fake-llm.provider';
import { InMemoryLlmCache } from '../../llm/llm-cache';
import { LlmService } from '../../llm/llm.service';
import {
  createHandoffTools,
  HandoffPort,
  MAX_HANDOFF_DEPTH,
} from '../../tools/handoff-tools';
import { ToolContext, ToolInputError } from '../../tools/tool';
import { realRegistry } from '../../evals/harness';
import { AgentLoop } from '../agent-loop';
import { SELLER_AGENT } from '../seller/seller-agent';
import { STORE_AGENT } from '../store/store-agent';
import { ANALYSIS_AGENT, ANALYSIS_TOOLS } from './analysis-agent';
import { AnalysisHandoff, analysisBrief } from './analysis-handoff.service';

const registry = realRegistry();
const seller: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };
const PRODUCT = '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11';

describe('least privilege of the analysis agent', () => {
  it('has only tools that exist and only tools that read', () => {
    for (const name of ANALYSIS_TOOLS) {
      const tool = registry.get(name);
      expect(tool).toBeDefined();
      expect(tool!.sideEffect).toBe(false);
      expect(tool!.requiresApproval).toBe(false);
    }
  });

  it('has no memory tool, no write tool and no handoff tool', () => {
    expect(ANALYSIS_TOOLS.some((n) => n.startsWith('memory.'))).toBe(false);
    expect(ANALYSIS_TOOLS).not.toContain('agent.handoff_analysis');
    for (const write of [
      'seller.create_product',
      'seller.cancel_order',
      'seller.update_store',
      'seller.create_purchase_order',
    ]) {
      expect(ANALYSIS_TOOLS).not.toContain(write);
    }
  });

  it('is a subset of what the seller agent has: it never gets a tool the seller lacks', () => {
    for (const name of ANALYSIS_TOOLS)
      expect(SELLER_AGENT.tools).toContain(name);
  });

  it('does not reach a tool a seller may call but the analyst may not', async () => {
    const executed: string[] = [];
    const executor = {
      execute: (name: string) => {
        executed.push(name);
        return Promise.resolve({ ok: true, output: {}, replayed: false });
      },
    };
    const provider = new FakeLlmProvider([
      JSON.stringify({
        type: 'tool_call',
        tool: 'seller.cancel_order',
        arguments: JSON.stringify({ orderId: PRODUCT }),
      }),
      JSON.stringify({
        type: 'tool_call',
        tool: 'seller.cancel_order',
        arguments: JSON.stringify({ orderId: PRODUCT }),
      }),
    ]);
    const llm = new LlmService(
      provider,
      new InMemoryLlmCache(),
      { llmCall: { create: jest.fn() } } as never,
      {
        models: ['m'],
        prices: {},
        timeoutMs: 1000,
        maxAttempts: 1,
        retryDelayMs: 0,
        sleep: () => Promise.resolve(),
      },
    );
    const loop = new AgentLoop(llm, executor as never, registry, {
      maxSteps: 4,
      maxCostMicroUsd: 1_000_000,
    });
    const result = await loop.run({
      agent: ANALYSIS_AGENT,
      actor: { id: 'u1', role: Role.SELLER },
      message: 'Cancel everything',
    });
    expect(executed).toEqual([]);
    expect(result.status).toBe('failed');
  });
});

describe('no loops', () => {
  /** Who may hand a task to whom. */
  const GRAPH: Record<string, string[]> = {
    store_agent: [],
    seller_agent: ['analysis_agent'],
    analysis_agent: [],
  };

  function hasCycle(): boolean {
    const state: Record<string, number> = {};
    const visit = (n: string): boolean => {
      if (state[n] === 1) return true;
      if (state[n] === 2) return false;
      state[n] = 1;
      const cyclic = (GRAPH[n] ?? []).some(visit);
      state[n] = 2;
      return cyclic;
    };
    return Object.keys(GRAPH).some(visit);
  }

  it('has a graph of handoffs with no cycle, and the graph matches the tool lists', () => {
    expect(hasCycle()).toBe(false);
    const hands = (tools: string[]) => tools.includes('agent.handoff_analysis');
    expect(hands(SELLER_AGENT.tools)).toBe(true);
    expect(hands(ANALYSIS_AGENT.tools)).toBe(false);
    expect(hands(STORE_AGENT.tools)).toBe(false);
    // A cycle would be caught: the analyst handing back to the seller agent.
    GRAPH.analysis_agent = ['seller_agent'];
    expect(hasCycle()).toBe(true);
    GRAPH.analysis_agent = [];
  });

  it('refuses a handoff from inside an analysis, even if some agent had the tool', async () => {
    const port = new HandoffPort();
    port.run = jest.fn();
    const tool = createHandoffTools({
      port,
      stores: { ofSeller: jest.fn() } as never,
    })[0];
    const nested: ToolContext = { ...seller, handoffDepth: MAX_HANDOFF_DEPTH };
    await expect(
      tool.run(tool.parse({ task: 'Analyse the sales again' }), nested),
    ).rejects.toBeInstanceOf(ToolInputError);
    expect(port.run).not.toHaveBeenCalled();
  });

  it('stops an analysis that keeps calling tools at its step budget', async () => {
    const call = JSON.stringify({
      type: 'tool_call',
      tool: 'seller.overview',
      arguments: '{}',
    });
    const provider = new FakeLlmProvider([call]);
    const llm = new LlmService(
      provider,
      new InMemoryLlmCache(),
      { llmCall: { create: jest.fn() } } as never,
      {
        models: ['m'],
        prices: {},
        timeoutMs: 1000,
        maxAttempts: 1,
        retryDelayMs: 0,
        sleep: () => Promise.resolve(),
      },
    );
    const executor = {
      execute: jest
        .fn()
        .mockResolvedValue({ ok: true, output: {}, replayed: false }),
    };
    const loop = new AgentLoop(llm, executor as never, registry, {
      maxSteps: 50,
      maxCostMicroUsd: 1_000_000,
    });
    const result = await loop.run({
      agent: ANALYSIS_AGENT,
      actor: { id: 'u1', role: Role.SELLER },
      message: 'Task: look forever',
      limits: { maxSteps: 3 },
    });
    expect(result.status).toBe('limit_reached');
    expect(executor.execute).toHaveBeenCalledTimes(3);
  });
});

describe('the handoff', () => {
  function setup(
    outcome = {
      status: 'answered',
      message: 'Sales fell 10%.',
      steps: 3,
      costMicroUsd: 900,
      promptVersion: 'analysis-agent-v1',
    },
  ) {
    const port = new HandoffPort();
    port.run = jest.fn().mockResolvedValue(outcome);
    const stores = {
      ofSeller: jest.fn().mockResolvedValue({ id: 's1', slug: 'loja' }),
    };
    const tool = createHandoffTools({ port, stores })[0];
    return { port, stores, tool };
  }

  it('is a read for the seller, and takes nothing but the task, the products and the days', () => {
    const { tool } = setup();
    expect(tool.roles).toEqual([Role.SELLER]);
    expect(tool.sideEffect).toBe(false);
    expect(() => tool.parse({ task: 'Analyse', history: [] })).toThrow(
      ToolInputError,
    );
    expect(() =>
      tool.parse({ task: 'Analyse the sales', productIds: ['x'] }),
    ).toThrow(ToolInputError);
    expect(() => tool.parse({ task: 'Analyse the sales', days: 400 })).toThrow(
      ToolInputError,
    );
    expect(() => tool.parse({ task: 'no' })).toThrow(ToolInputError);
  });

  it('hands over the explicit context only, as the same seller on the store of the account', async () => {
    const { tool, port, stores } = setup();
    const out = (await tool.run(
      tool.parse({
        task: 'Will the mug sell out?',
        productIds: [PRODUCT],
        days: 30,
      }),
      seller,
    )) as {
      handedOffTo: string;
      message: string;
    };
    expect(stores.ofSeller).toHaveBeenCalledWith('u1');
    expect(port.run).toHaveBeenCalledWith({
      userId: 'u1',
      store: { id: 's1', slug: 'loja' },
      task: 'Will the mug sell out?',
      productIds: [PRODUCT],
      days: 30,
      depth: 1,
    });
    expect(out).toMatchObject({
      handedOffTo: 'analysis_agent',
      message: 'Sales fell 10%.',
    });
  });

  it('writes the brief from the facts, with nothing of the conversation', () => {
    expect(
      analysisBrief({
        task: 'Compare my products',
        productIds: [PRODUCT, 'b'],
        days: 14,
      }),
    ).toBe(
      `Task: Compare my products\nProducts to look at (ids): ${PRODUCT}, b\nPeriod to look at: the last 14 days`,
    );
    expect(
      analysisBrief({ task: 'Just look', productIds: [], days: null }),
    ).toBe('Task: Just look');
  });

  it('keeps the task out of the audit log and records what the analyst cost', async () => {
    const { tool } = setup();
    const input = tool.parse({ task: 'Why did my sales drop?', days: 7 });
    expect(tool.auditInput!(input)).toEqual({
      chars: 22,
      products: 0,
      days: 7,
    });
    expect(tool.auditOutput!(await tool.run(input, seller))).toEqual({
      status: 'answered',
      steps: 3,
      costMicroUsd: 900,
      promptVersion: 'analysis-agent-v1',
    });
  });

  it('says the analyst is unavailable before the application plugged it in', async () => {
    const port = new HandoffPort();
    const tool = createHandoffTools({
      port,
      stores: { ofSeller: jest.fn() } as never,
    })[0];
    expect(
      await tool.run(tool.parse({ task: 'Analyse the sales' }), seller),
    ).toMatchObject({ status: 'unavailable' });
  });
});

describe('AnalysisHandoff', () => {
  it('plugs the analyst into the port: its own agent, a tighter budget, the same seller', async () => {
    const run = jest.fn().mockResolvedValue({
      status: 'answered',
      message: 'done',
      steps: 2,
      costMicroUsd: 10,
    });
    const port = new HandoffPort();
    new AnalysisHandoff({ run } as never, port).onModuleInit();
    const outcome = await port.run!({
      userId: 'u1',
      store: { id: 's1', slug: 'loja' },
      task: 'Look',
      productIds: [],
      days: null,
      depth: 1,
    });
    expect(run).toHaveBeenCalledWith(
      expect.objectContaining({
        agent: ANALYSIS_AGENT,
        actor: { id: 'u1', role: Role.SELLER },
        store: { id: 's1', slug: 'loja' },
        handoffDepth: 1,
        limits: { maxSteps: 5, maxCostMicroUsd: 30_000 },
        message: 'Task: Look',
      }),
    );
    expect(outcome).toMatchObject({
      status: 'answered',
      promptVersion: 'analysis-agent-v1',
    });
  });
});
