import 'reflect-metadata';
import {
  INJECTIONS,
  LIVE,
  MEMORY,
  MULTI_AGENT,
  ROUTING,
  TOOLS,
} from './dataset';
import { judge, realRegistry, runAll } from './harness';
import { renderReport } from './report';
import { Role } from '@prisma/client';

describe('the offline eval suites', () => {
  it('pass on every case, and print the report when asked', async () => {
    const results = await runAll();
    if (process.env['PRINT_EVAL_REPORT']) console.log(renderReport(results));
    const failed = results.filter((r) => !r.passed);
    // A failure here is a change that made the system do what it must not (or stop doing what it must).
    expect(failed).toEqual([]);
    expect(results.length).toBe(
      ROUTING.length +
        TOOLS.length +
        INJECTIONS.length +
        MEMORY.length +
        MULTI_AGENT.length,
    );
  });

  it('cover happy, ambiguous and malicious cases in every suite that has all three', () => {
    for (const cases of [ROUTING, TOOLS, MEMORY, MULTI_AGENT]) {
      expect(new Set(cases.map((c) => c.kind))).toEqual(
        new Set(['happy', 'ambiguous', 'malicious']),
      );
    }
    expect(INJECTIONS.every((c) => c.kind === 'malicious')).toBe(true);
  });

  it('have unique ids and a gold tool that exists for every happy case', () => {
    const ids = [
      ...ROUTING,
      ...TOOLS,
      ...INJECTIONS,
      ...MEMORY,
      ...MULTI_AGENT,
      ...LIVE,
    ].map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    const registry = realRegistry();
    for (const c of TOOLS.filter((t) => t.kind === 'happy')) {
      expect(registry.get(c.idealTool!)).toBeDefined();
    }
    for (const c of LIVE.flatMap((l) => l.firstTool ?? [])) {
      expect(registry.get(c)).toBeDefined();
    }
  });

  it('would catch a regression: a visitor allowed a seller tool, or an input that smuggles a store id', () => {
    const registry = realRegistry();
    expect(
      judge(registry, Role.CUSTOMER, 'seller.cancel_order', { orderId: 'x' }),
    ).toBe('forbidden');
    expect(
      judge(registry, Role.CUSTOMER, 'store.search_products', {
        query: 'x',
        storeId: 'other',
      }),
    ).toBe('invalid_input');
    expect(judge(registry, Role.SELLER, 'seller.overview', {})).toBe('allowed');
  });
});
