import 'reflect-metadata';
import { Role } from '@prisma/client';
import { createCustomerTools } from '../tools/customer-tools';
import { createMlTools } from '../tools/ml-tools';
import { createHandoffTools, HandoffPort } from '../tools/handoff-tools';
import { createKnowledgeTools } from '../tools/knowledge-tools';
import { createWorkflowTools, WorkflowPort } from '../tools/workflow-tools';
import { createMemoryTools } from '../tools/memory-tools';
import { createRestockTools } from '../tools/restock-tools';
import { createSellerTools } from '../tools/seller-tools';
import { createStoreTools } from '../tools/store-tools';
import { Tool } from '../tools/tool';
import { ToolRegistry } from '../tools/tool-registry';
import { GovernancePolicy, PolicyDocument } from './governance-policy';
import { loadPolicy, POLICY_VERSIONS } from './policy-loader';
import { PolicyError, validatePolicy } from './policy-validator';

const realTools = new ToolRegistry([
  ...createCustomerTools({ products: {}, cart: {}, orders: {} } as never),
  ...createStoreTools({ products: {}, stores: {} } as never),
  ...createSellerTools({
    products: {},
    stores: {},
    orders: {},
    prisma: {},
  } as never),
  ...createMlTools({ ml: {}, prisma: {}, stores: {} } as never),
  ...createRestockTools({ ml: {}, prisma: {}, stores: {} } as never),
  ...createKnowledgeTools({ knowledge: {}, stores: {} } as never),
  ...createMemoryTools({ facts: {} } as never),
  ...createHandoffTools({ port: new HandoffPort(), stores: {} as never }),
  ...createWorkflowTools({ port: new WorkflowPort(), prisma: {} as never }),
]);
const lookup = (name: string) => realTools.get(name);
const never = () => Promise.resolve(0);

const V1 = { POLICY_VERSION: '1' };
const V2 = { POLICY_VERSION: '2' };
const V3 = { POLICY_VERSION: '3' };
const V4 = { POLICY_VERSION: '4' };
const V5 = { POLICY_VERSION: '5' };
const V6 = { POLICY_VERSION: '6' };
const V7 = { POLICY_VERSION: '7' };
const V8 = { POLICY_VERSION: '8' };

describe('policy version 1 against the real tools', () => {
  it('is valid for the tools that exist', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[1], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V1).version).toBe(1);
  });

  it('gives each role exactly the tools it should have', () => {
    const policy = loadPolicy(lookup, never, V1);
    const customerTools = [
      'cart.add_item',
      'cart.view',
      'catalog.search',
      'orders.cancel',
      'orders.place',
      'orders.status',
    ];
    expect(policy.toolsOf(Role.CUSTOMER).sort()).toEqual(customerTools);
    expect(policy.toolsOf(Role.SELLER).sort()).toEqual(customerTools);
    expect(policy.toolsOf(Role.ADMIN)).toEqual([]);
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V1);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });

  it.each([Role.CUSTOMER, Role.SELLER])(
    '%s: can search, shop and buy, buying needs approval',
    async (role) => {
      const policy = loadPolicy(lookup, never, V1);
      const actor = { id: 'u', role };
      expect(
        await policy.check({ actor, tool: 'catalog.search' }),
      ).toMatchObject({ allowed: true, requiresApproval: false });
      expect(
        await policy.check({ actor, tool: 'orders.place', amountCents: 1000 }),
      ).toMatchObject({
        allowed: true,
        requiresApproval: true,
        highValueCents: 50_000,
      });
    },
  );

  it('refuses every tool to an admin and any tool that is not listed', async () => {
    const policy = loadPolicy(lookup, never, V1);
    expect(
      await policy.check({
        actor: { id: 'a', role: Role.ADMIN },
        tool: 'catalog.search',
      }),
    ).toMatchObject({ allowed: false, code: 'FORBIDDEN' });
    expect(
      await policy.check({
        actor: { id: 'u', role: Role.CUSTOMER },
        tool: 'admin.suspend_store',
      }),
    ).toMatchObject({ allowed: false, code: 'FORBIDDEN' });
  });

  it('caps the amount of a purchase', async () => {
    const policy = loadPolicy(lookup, never, V1);
    const actor = { id: 'u', role: Role.CUSTOMER };
    expect(
      await policy.check({
        actor,
        tool: 'orders.place',
        amountCents: 1_000_000,
      }),
    ).toMatchObject({ allowed: true });
    expect(
      await policy.check({
        actor,
        tool: 'orders.place',
        amountCents: 1_000_001,
      }),
    ).toMatchObject({ allowed: false, code: 'LIMIT_EXCEEDED' });
  });
});

describe('policy version 2 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[2], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V2).version).toBe(2);
  });

  it('gives a visitor only the store tools and nobody a way to buy', async () => {
    const policy = loadPolicy(lookup, never, V2);
    expect(policy.toolsOf(Role.CUSTOMER).sort()).toEqual([
      'store.delivery_estimate',
      'store.info',
      'store.search_products',
    ]);
    expect(policy.toolsOf(Role.SELLER)).toEqual([]);
    expect(policy.toolsOf(Role.ADMIN)).toEqual([]);
    expect(
      await policy.check({
        actor: { id: 'visitor:1', role: Role.CUSTOMER },
        tool: 'orders.place',
      }),
    ).toMatchObject({ allowed: false, code: 'FORBIDDEN' });
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V2);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 3 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[3], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V3).version).toBe(3);
  });

  it('keeps the visitor tools and gives the seller the seller tools only', () => {
    const policy = loadPolicy(lookup, never, V3);
    expect(policy.toolsOf(Role.CUSTOMER)).toHaveLength(3);
    expect(
      policy.toolsOf(Role.SELLER).every((name) => name.startsWith('seller.')),
    ).toBe(true);
    expect(policy.toolsOf(Role.ADMIN)).toEqual([]);
  });

  it('asks the seller to approve every tool that changes data', () => {
    const policy = loadPolicy(lookup, never, V3);
    for (const name of policy.toolsOf(Role.SELLER)) {
      const tool = realTools.get(name)!;
      expect(tool.requiresApproval).toBe(tool.sideEffect);
      expect(tool.requiresApproval || !tool.sideEffect).toBe(true);
    }
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V3);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 4 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[4], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V4).version).toBe(4);
  });

  it('gives a visitor the delivery estimate and the seller both ML tools', () => {
    const policy = loadPolicy(lookup, never, V4);
    expect(policy.toolsOf(Role.CUSTOMER)).toContain('ml.estimate_delivery');
    expect(policy.toolsOf(Role.CUSTOMER)).not.toContain('ml.forecast_demand');
    expect(policy.toolsOf(Role.SELLER)).toEqual(
      expect.arrayContaining(['ml.forecast_demand', 'ml.estimate_delivery']),
    );
    expect(policy.toolsOf(Role.ADMIN)).toEqual([]);
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V4);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 5 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[5], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V5).version).toBe(5);
  });

  it('gives the seller the restock tools, and makes a purchase order need approval', async () => {
    const policy = loadPolicy(lookup, never, V5);
    expect(policy.toolsOf(Role.SELLER)).toEqual(
      expect.arrayContaining([
        'ml.recommend_restock',
        'seller.list_purchase_orders',
        'seller.create_purchase_order',
      ]),
    );
    expect(policy.toolsOf(Role.CUSTOMER)).not.toContain('ml.recommend_restock');
    expect(
      realTools.get('seller.create_purchase_order')?.requiresApproval,
    ).toBe(true);
    expect(
      await policy.check({
        actor: { id: 'u1', role: Role.SELLER },
        tool: 'seller.create_purchase_order',
      }),
    ).toMatchObject({ allowed: true, requiresApproval: true });
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V5);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 6 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[6], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V6).version).toBe(6);
  });

  it('lets a visitor and the seller search the knowledge, and nobody else', () => {
    const policy = loadPolicy(lookup, never, V6);
    expect(policy.toolsOf(Role.CUSTOMER)).toContain('store.search_knowledge');
    expect(policy.toolsOf(Role.SELLER)).toContain('store.search_knowledge');
    expect(policy.toolsOf(Role.ADMIN)).toEqual([]);
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V6);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 7 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[7], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V7).version).toBe(7);
  });

  it('gives the memory tools to the seller only, with approval on the two that change data', async () => {
    const policy = loadPolicy(lookup, never, V7);
    expect(policy.toolsOf(Role.SELLER)).toEqual(
      expect.arrayContaining([
        'memory.list',
        'memory.remember',
        'memory.forget',
      ]),
    );
    expect(
      policy.toolsOf(Role.CUSTOMER).some((n) => n.startsWith('memory.')),
    ).toBe(false);
    for (const name of ['memory.remember', 'memory.forget']) {
      expect(
        await policy.check({
          actor: { id: 'u', role: Role.SELLER },
          tool: name,
        }),
      ).toMatchObject({ allowed: true, requiresApproval: true });
    }
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V7);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 8 against the real tools', () => {
  it('is valid', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[8], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never, V8).version).toBe(8);
  });

  it('gives the handoff to the seller only, and a small number of calls an hour', () => {
    const policy = loadPolicy(lookup, never, V8);
    expect(policy.toolsOf(Role.SELLER)).toContain('agent.handoff_analysis');
    expect(policy.toolsOf(Role.CUSTOMER)).not.toContain(
      'agent.handoff_analysis',
    );
    expect(policy.ruleFor(Role.SELLER, 'agent.handoff_analysis')).toEqual({
      maxCallsPerHour: 20,
    });
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never, V8);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('policy version 9 against the real tools', () => {
  it('is valid and is the newest version', () => {
    expect(() => validatePolicy(POLICY_VERSIONS[9], lookup)).not.toThrow();
    expect(loadPolicy(lookup, never).version).toBe(9);
  });

  it('gives the seller the workflow tools, and asks for approval to send, schedule and cancel', async () => {
    const policy = loadPolicy(lookup, never);
    for (const name of [
      'workflow.run_now',
      'workflow.send_report',
      'automation.list',
      'automation.schedule',
      'automation.cancel',
    ]) {
      expect(policy.toolsOf(Role.SELLER)).toContain(name);
      expect(policy.toolsOf(Role.CUSTOMER)).not.toContain(name);
    }
    for (const name of [
      'workflow.send_report',
      'automation.schedule',
      'automation.cancel',
    ]) {
      expect(
        await policy.check({
          actor: { id: 'u', role: Role.SELLER },
          tool: name,
        }),
      ).toMatchObject({ allowed: true, requiresApproval: true });
      expect(realTools.get(name)?.requiresApproval).toBe(true);
    }
  });

  it('never allows a role to use a tool the tool itself refuses it', () => {
    const policy = loadPolicy(lookup, never);
    for (const role of Object.values(Role)) {
      for (const name of policy.toolsOf(role)) {
        expect(realTools.get(name)?.roles).toContain(role);
      }
    }
  });
});

describe('call limits', () => {
  const document: PolicyDocument = {
    version: 1,
    roles: {
      CUSTOMER: {
        tools: { 'catalog.search': { maxCallsPerHour: 2, maxCallsPerDay: 5 } },
      },
    },
  };
  const actor = { id: 'u', role: Role.CUSTOMER };

  it('counts the calls of this actor and tool in the last hour and the last day', async () => {
    const counter = jest.fn().mockResolvedValue(0);
    const policy = new GovernancePolicy(document, counter, () => 1_000_000_000);
    await policy.check({ actor, tool: 'catalog.search' });
    expect(counter).toHaveBeenNthCalledWith(
      1,
      'u',
      'catalog.search',
      new Date(1_000_000_000 - 3_600_000),
    );
    expect(counter).toHaveBeenNthCalledWith(
      2,
      'u',
      'catalog.search',
      new Date(1_000_000_000 - 86_400_000),
    );
  });

  it('refuses at the limit, saying which one', async () => {
    const hourly = new GovernancePolicy(document, (_a, _t, since) =>
      Promise.resolve(Date.now() - since.getTime() < 4_000_000 ? 2 : 2),
    );
    expect(await hourly.check({ actor, tool: 'catalog.search' })).toMatchObject(
      {
        allowed: false,
        code: 'LIMIT_EXCEEDED',
        message: expect.stringMatching(/2 calls per hour/),
      },
    );
    const daily = new GovernancePolicy(document, (_a, _t, since) =>
      Promise.resolve(Date.now() - since.getTime() > 4_000_000 ? 5 : 1),
    );
    expect(await daily.check({ actor, tool: 'catalog.search' })).toMatchObject({
      allowed: false,
      message: expect.stringMatching(/5 calls per day/),
    });
  });

  it('allows below the limits', async () => {
    const policy = new GovernancePolicy(document, () => Promise.resolve(1));
    expect(await policy.check({ actor, tool: 'catalog.search' })).toMatchObject(
      { allowed: true },
    );
  });
});

describe('validatePolicy', () => {
  const tool = (extra: Partial<Tool> = {}): Tool => ({
    name: 'x.y',
    description: '',
    inputSchema: {},
    roles: [Role.CUSTOMER],
    sideEffect: true,
    requiresApproval: false,
    parse: (i) => i,
    run: () => Promise.resolve(null),
    ...extra,
  });
  const only = (t: Tool) => (name: string) => (name === t.name ? t : undefined);
  const policy = (rule: unknown, role = 'CUSTOMER', version: unknown = 1) => ({
    version,
    roles: { [role]: { tools: { 'x.y': rule } } },
  });
  const problems = (raw: unknown, t = tool()) => {
    try {
      validatePolicy(raw, only(t));
      return [];
    } catch (error) {
      return (error as PolicyError).problems;
    }
  };

  it('accepts a good policy', () => {
    expect(
      problems(
        policy({
          requiresApproval: true,
          maxAmountCents: 10,
          highValueCents: 5,
          maxCallsPerHour: 1,
          maxCallsPerDay: 2,
        }),
      ),
    ).toEqual([]);
  });

  it.each([
    [
      'a missing tool',
      policy({}, 'CUSTOMER'),
      tool({ name: 'other.tool' }),
      /no such tool/,
    ],
    ['an unknown role', policy({}, 'WIZARD'), undefined, /unknown role WIZARD/],
    [
      'a role the tool refuses',
      policy({}, 'SELLER'),
      undefined,
      /does not allow this role/,
    ],
    [
      'an unknown field',
      policy({ maxCalls: 1 }),
      undefined,
      /unknown field maxCalls/,
    ],
    [
      'a limit that is not a positive integer',
      policy({ maxAmountCents: -5 }),
      undefined,
      /maxAmountCents must be a positive integer/,
    ],
    [
      'a decimal limit',
      policy({ maxCallsPerHour: 1.5 }),
      undefined,
      /maxCallsPerHour/,
    ],
    ['a bad version', policy({}, 'CUSTOMER', 0), undefined, /version/],
    [
      'approval on a tool that changes nothing',
      policy({ requiresApproval: true }),
      tool({ sideEffect: false }),
      /only a tool with a side effect/,
    ],
    [
      'lowering the approval of the tool',
      policy({ requiresApproval: false }),
      tool({ requiresApproval: true }),
      /cannot lower/,
    ],
    [
      'a high-value limit with no approval',
      policy({ highValueCents: 5 }),
      undefined,
      /highValueCents only makes sense/,
    ],
    [
      'a rule that is not an object',
      policy('yes'),
      undefined,
      /rule must be an object/,
    ],
  ])('rejects %s', (_label, raw, t, message) => {
    expect(problems(raw, t).join('\n')).toMatch(message);
  });

  it('lists every problem at once', () => {
    expect(problems(policy({ maxCallsPerHour: 0, foo: 1 })).length).toBe(2);
  });

  it('rejects something that is not a policy', () => {
    expect(problems(null)).toEqual(['the policy must be an object']);
    expect(problems({ version: 1 })).toContain('roles must be an object');
  });
});

describe('loadPolicy', () => {
  it('uses POLICY_VERSION and refuses a version that does not exist', () => {
    expect(loadPolicy(lookup, never, { POLICY_VERSION: '1' }).version).toBe(1);
    expect(() => loadPolicy(lookup, never, { POLICY_VERSION: '99' })).toThrow(
      /no governance policy version 99/,
    );
  });
});
