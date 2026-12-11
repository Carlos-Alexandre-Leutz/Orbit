import 'reflect-metadata';
import { Role } from '@prisma/client';
import {
  createWorkflowTools,
  WorkflowPort,
  MAX_AUTOMATIONS,
} from '../tools/workflow-tools';
import { Tool, ToolContext, ToolInputError } from '../tools/tool';
import { AutomationScheduler } from './automation.scheduler';
import { AwaitApproval, RunStore, WorkflowEngine } from './engine';
import { analyze, draftReport, ReportData, remindersOf } from './report';
import { nextRun } from './schedule';
import { WorkflowService } from './workflow.service';

function runStore() {
  const calls: string[] = [];
  const store: RunStore = {
    progress: (_id, u) => {
      calls.push(`progress:${u.currentStep}`);
      return Promise.resolve();
    },
    waiting: (_id, u) => {
      calls.push(`waiting:${u.currentStep}:${u.approvalId}`);
      return Promise.resolve();
    },
    complete: () => {
      calls.push('complete');
      return Promise.resolve();
    },
    fail: (_id, u) => {
      calls.push(`fail:${u.currentStep}:${u.error}`);
      return Promise.resolve();
    },
  };
  return { store, calls };
}
const ctx = {
  runId: 'r1',
  userId: 'u1',
  storeId: 's1',
  now: new Date('2026-12-01T12:00:00Z'),
};

describe('WorkflowEngine', () => {
  it('runs the steps in order, keeps the output of each by name and completes', async () => {
    const { store, calls } = runStore();
    const out = await new WorkflowEngine(store).run(
      {
        kind: 'k',
        steps: [
          { name: 'a', run: () => Promise.resolve(1) },
          { name: 'b', run: (c) => Promise.resolve((c.state.a as number) + 1) },
        ],
      },
      ctx,
    );
    expect(out).toEqual({ outcome: 'COMPLETED', state: { a: 1, b: 2 } });
    expect(calls).toEqual(['progress:a', 'progress:b', 'complete']);
  });

  it('stops to wait for an approval, without failing and without running the later steps', async () => {
    const { store, calls } = runStore();
    const later = jest.fn();
    const out = await new WorkflowEngine(store).run(
      {
        kind: 'k',
        steps: [
          { name: 'a', run: () => Promise.resolve('ok') },
          { name: 'ask', run: () => Promise.reject(new AwaitApproval('ap1')) },
          { name: 'after', run: later },
        ],
      },
      ctx,
    );
    expect(out.outcome).toBe('WAITING_APPROVAL');
    expect(calls).toEqual(['progress:a', 'waiting:ask:ap1']);
    expect(later).not.toHaveBeenCalled();
  });

  it('fails the run with the step and the message when a step throws, and stops there', async () => {
    const { store, calls } = runStore();
    const later = jest.fn();
    const out = await new WorkflowEngine(store).run(
      {
        kind: 'k',
        steps: [
          { name: 'boom', run: () => Promise.reject(new Error('no data')) },
          { name: 'after', run: later },
        ],
      },
      ctx,
    );
    expect(out.outcome).toBe('FAILED');
    expect(calls).toEqual(['fail:boom:no data']);
    expect(later).not.toHaveBeenCalled();
  });

  it('does not run a step twice when it is given the state of a run that already did it', async () => {
    const { store } = runStore();
    const a = jest.fn().mockResolvedValue('again');
    const out = await new WorkflowEngine(store).run(
      { kind: 'k', steps: [{ name: 'a', run: a }] },
      ctx,
      { a: 'before' },
    );
    expect(a).not.toHaveBeenCalled();
    expect(out.state.a).toBe('before');
  });
});

const day = (n: number, revenueCents: number, orders: number) => ({
  date: `2026-11-${String(n).padStart(2, '0')}`,
  revenueCents,
  orders,
});
const data = (over: Partial<ReportData> = {}): ReportData => ({
  byDay: [
    ...Array.from({ length: 7 }, (_, i) => day(i + 1, 1000, 1)),
    ...Array.from({ length: 7 }, (_, i) => day(i + 8, 1500, 2)),
  ],
  topProducts: [{ name: 'Mug', units: 20, revenueCents: 90000 }],
  stock: [
    { name: 'Mug', stock: 4, daysOfStock: 2 },
    { name: 'Pen', stock: 0, daysOfStock: null },
    { name: 'Lamp', stock: 50, daysOfStock: 90 },
  ],
  stalledOrders: [{ id: 'o1', daysWaiting: 5, totalCents: 4000 }],
  abandonedCarts: { carts: 3, valueCents: 12345 },
  ...over,
});

describe('the report', () => {
  it('compares the last 7 days with the 7 before and names the best seller', () => {
    const a = analyze(data());
    expect(a.thisWeek).toEqual({ revenueCents: 10500, orders: 14 });
    expect(a.lastWeek).toEqual({ revenueCents: 7000, orders: 7 });
    expect(a.revenueChangePercent).toBe(50);
    expect(a.topProduct).toBe('Mug');
  });

  it('has no change when the week before sold nothing', () => {
    const a = analyze(
      data({
        byDay: Array.from({ length: 14 }, (_, i) =>
          day(i + 1, i >= 7 ? 500 : 0, i >= 7 ? 1 : 0),
        ),
      }),
    );
    expect(a.revenueChangePercent).toBeNull();
  });

  it('reminds about stock that runs out, paid orders that wait and abandoned carts, and not about healthy stock', () => {
    const r = remindersOf(data());
    expect(
      r.some((x) => x.startsWith('Restock Pen') && x.includes('out of stock')),
    ).toBe(true);
    expect(
      r.some((x) => x.includes('Restock Mug') && x.includes('about 2 days')),
    ).toBe(true);
    expect(r.join(' ')).not.toContain('Lamp');
    expect(
      r.some(
        (x) => x.includes('1 paid order(s)') && x.includes('oldest 5 days'),
      ),
    ).toBe(true);
    expect(
      r.some((x) => x.includes('3 cart(s)') && x.includes('$123.45')),
    ).toBe(true);
    expect(
      remindersOf(
        data({
          stock: [],
          stalledOrders: [],
          abandonedCarts: { carts: 0, valueCents: 0 },
        }),
      ),
    ).toEqual([]);
  });

  it('drafts the weekly report with the numbers, and the digest with only the reminders', () => {
    const weekly = draftReport('Loja', analyze(data()), 'weekly_report');
    expect(weekly.subject).toBe('Loja: weekly report');
    expect(weekly.text).toContain('Last 7 days: $105.00 from 14 order(s).');
    expect(weekly.text).toContain('up 50% on the week before');
    expect(weekly.text).toContain('Best seller: Mug.');
    const digest = draftReport('Loja', analyze(data()), 'daily_digest');
    expect(digest.subject).toBe('Loja: daily digest');
    expect(digest.text).not.toContain('Last 7 days');
    expect(
      draftReport(
        'Loja',
        analyze(
          data({
            stock: [],
            stalledOrders: [],
            abandonedCarts: { carts: 0, valueCents: 0 },
          }),
        ),
        'daily_digest',
      ).text,
    ).toBe('Nothing needs your attention today.');
  });
});

describe('nextRun', () => {
  const from = new Date('2026-12-01T12:00:00Z'); // a Tuesday
  it('finds the next weekday at the hour, strictly after now', () => {
    expect(nextRun(from, { weekday: 1, hour: 9 }).toISOString()).toBe(
      '2026-12-07T09:00:00.000Z',
    );
    expect(nextRun(from, { weekday: 2, hour: 13 }).toISOString()).toBe(
      '2026-12-01T13:00:00.000Z',
    );
    expect(nextRun(from, { weekday: 2, hour: 12 }).toISOString()).toBe(
      '2026-12-08T12:00:00.000Z',
    );
  });
  it('runs every day for a daily one', () => {
    expect(nextRun(from, { weekday: null, hour: 8 }).toISOString()).toBe(
      '2026-12-02T08:00:00.000Z',
    );
    expect(nextRun(from, { weekday: null, hour: 18 }).toISOString()).toBe(
      '2026-12-01T18:00:00.000Z',
    );
  });
});

function service() {
  const rows: Record<
    string,
    {
      state: Record<string, unknown>;
      status: string;
      approvalId: string | null;
      error: string | null;
    }
  > = {};
  const prisma = {
    workflowRun: {
      create: jest.fn(({ data: d }: { data: Record<string, unknown> }) => {
        rows.run1 = {
          state: {},
          status: 'RUNNING',
          approvalId: null,
          error: null,
        };
        return Promise.resolve({ id: 'run1', ...d });
      }),
      update: jest.fn(
        ({
          where,
          data: d,
        }: {
          where: { id: string };
          data: Record<string, unknown>;
        }) => {
          Object.assign(rows[where.id], d);
          return Promise.resolve({});
        },
      ),
      findUnique: jest.fn(({ where }: { where: { id: string } }) =>
        Promise.resolve(rows[where.id]),
      ),
      findFirst: jest.fn(
        ({ where }: { where: { id: string; userId: string } }) =>
          Promise.resolve(
            where.userId === 'u1' ? (rows[where.id] ?? null) : null,
          ),
      ),
    },
    order: {
      findMany: jest.fn().mockResolvedValue([
        {
          id: 'o1',
          paidAt: new Date('2026-11-25T00:00:00Z'),
          totalCents: 4000,
        },
      ]),
    },
    cart: {
      findMany: jest
        .fn()
        .mockResolvedValue([
          { items: [{ quantity: 2, product: { priceCents: 1000 } }] },
        ]),
    },
    user: {
      findUniqueOrThrow: jest
        .fn()
        .mockResolvedValue({ email: 'joao@example.com' }),
    },
  };
  const stores = {
    ofSeller: jest.fn().mockResolvedValue({ id: 's1', name: 'Loja do João' }),
    salesOf: jest.fn().mockResolvedValue({
      byDay: data().byDay,
      topProducts: [{ name: 'Mug', units: 20, revenueCents: 90000 }],
    }),
    stockOf: jest.fn().mockResolvedValue({
      items: [{ name: 'Pen', stock: 0, daysLeft: null }],
    }),
  };
  const executor = {
    execute: jest.fn().mockResolvedValue({
      ok: false,
      error: {
        code: 'APPROVAL_REQUIRED',
        message: 'wait',
        approvalId: 'ap1',
      },
    }),
  };
  const mail = { sendText: jest.fn().mockResolvedValue(undefined) };
  const store = {
    progress: (
      id: string,
      u: { currentStep: string; state: Record<string, unknown> },
    ) => prisma.workflowRun.update({ where: { id }, data: u }),
    waiting: (
      id: string,
      u: {
        currentStep: string;
        state: Record<string, unknown>;
        approvalId?: string;
      },
    ) =>
      prisma.workflowRun.update({
        where: { id },
        data: { status: 'WAITING_APPROVAL', ...u },
      }),
    complete: (id: string, state: Record<string, unknown>) =>
      prisma.workflowRun.update({
        where: { id },
        data: { status: 'COMPLETED', state },
      }),
    fail: (id: string, u: { error: string }) =>
      prisma.workflowRun.update({
        where: { id },
        data: { status: 'FAILED', error: u.error },
      }),
  };
  return {
    rows,
    prisma,
    stores,
    executor,
    mail,
    svc: new WorkflowService(
      prisma as never,
      stores as never,
      executor as never,
      mail as never,
      store as never,
    ),
  };
}

describe('WorkflowService', () => {
  it('queries, analyzes, drafts, and then waits for the seller to approve the e-mail', async () => {
    const { svc, rows, executor, stores } = service();
    const out = await svc.start('weekly_report', 'u1', 'manual');
    expect(stores.salesOf).toHaveBeenCalledWith('u1', 14);
    expect(out).toMatchObject({
      runId: 'run1',
      status: 'WAITING_APPROVAL',
      approvalId: 'ap1',
    });
    expect(out.draft!.subject).toBe('Loja do João: weekly report');
    expect(out.draft!.text).toContain('Restock Pen');
    expect(Object.keys(rows.run1.state)).toEqual(['query', 'analyze', 'draft']);
    // The only thing proposed is the send, as the seller, with the run id as the key.
    expect(executor.execute).toHaveBeenCalledWith(
      'workflow.send_report',
      { runId: 'run1' },
      expect.objectContaining({
        actor: { id: 'u1', role: Role.SELLER },
        idempotencyKey: 'workflow-run1',
      }),
    );
  });

  it('reads only the store of the seller: stalled orders and carts are asked for that store', async () => {
    const { svc, prisma } = service();
    await svc.start('daily_digest', 'u1', 'schedule');
    expect(prisma.order.findMany.mock.calls[0][0].where).toMatchObject({
      storeId: 's1',
      status: 'PAID',
    });
    expect(prisma.cart.findMany.mock.calls[0][0].where).toMatchObject({
      storeId: 's1',
    });
  });

  it('fails the run, with the message, when the send is not held for an approval', async () => {
    const { svc, executor } = service();
    executor.execute.mockResolvedValue({
      ok: true,
      output: {},
      replayed: false,
    });
    const out = await svc.start('weekly_report', 'u1', 'manual');
    expect(out.status).toBe('FAILED');
    expect(out.error).toContain('without an approval');
  });

  it('sends the draft to the seller e-mail only for their own run, and completes it', async () => {
    const { svc, rows, mail } = service();
    await svc.start('weekly_report', 'u1', 'manual');
    expect(await svc.send('u1', 'run1')).toEqual({ to: 'joao@example.com' });
    expect(mail.sendText).toHaveBeenCalledWith(
      'joao@example.com',
      'Loja do João: weekly report',
      expect.stringContaining('Last 7 days'),
    );
    expect(rows.run1.status).toBe('COMPLETED');
    await expect(svc.send('someone-else', 'run1')).rejects.toThrow(
      'does not exist',
    );
  });
});

describe('the workflow tools', () => {
  const seller: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };
  const NOW = new Date('2026-12-01T12:00:00Z');

  function tools(count = 0) {
    const port = new WorkflowPort();
    port.start = jest.fn().mockResolvedValue({
      runId: 'r',
      status: 'WAITING_APPROVAL',
      approvalId: 'a',
      error: null,
      draft: { subject: 's', text: 't' },
    });
    port.send = jest.fn().mockResolvedValue({ to: 'x@y.z' });
    const prisma = {
      store: { findUnique: jest.fn().mockResolvedValue({ id: 's1' }) },
      workflowRun: {
        findFirst: jest.fn().mockResolvedValue({
          kind: 'weekly_report',
          state: {
            draft: { subject: 'Weekly', text: 'Sales   were up\n10%' },
          },
        }),
      },
      automation: {
        findMany: jest.fn().mockResolvedValue([
          {
            id: 'a1',
            kind: 'weekly_report',
            weekday: 1,
            hour: 9,
            enabled: true,
            nextRunAt: NOW,
            lastRunAt: null,
          },
        ]),
        count: jest.fn().mockResolvedValue(count),
        create: jest.fn().mockResolvedValue({ id: 'a2', nextRunAt: NOW }),
        deleteMany: jest.fn().mockResolvedValue({ count: 1 }),
      },
    };
    const byName = Object.fromEntries(
      createWorkflowTools({
        port,
        prisma: prisma as never,
        now: () => NOW,
      }).map((t) => [t.name, t]),
    ) as Record<string, Tool>;
    return { port, prisma, byName };
  }

  it('are for the seller, and sending, scheduling and cancelling wait for an approval', () => {
    const { byName } = tools();
    for (const t of Object.values(byName))
      expect(t.roles).toEqual([Role.SELLER]);
    for (const n of [
      'workflow.send_report',
      'automation.schedule',
      'automation.cancel',
    ])
      expect(byName[n].requiresApproval).toBe(true);
    for (const n of ['workflow.run_now', 'automation.list'])
      expect(byName[n].requiresApproval).toBe(false);
  });

  it('prepares a report now through the port, as the seller, without sending', async () => {
    const { byName, port } = tools();
    const out = (await byName['workflow.run_now'].run(
      byName['workflow.run_now'].parse({ kind: 'daily_digest' }),
      seller,
    )) as { status: string };
    expect(port.start).toHaveBeenCalledWith('daily_digest', 'u1');
    expect(port.send).not.toHaveBeenCalled();
    expect(out.status).toBe('WAITING_APPROVAL');
    expect(() => byName['workflow.run_now'].parse({ kind: 'monthly' })).toThrow(
      ToolInputError,
    );
  });

  it('shows the exact message on the approval card, and sends it for the seller of the run', async () => {
    const { byName, port } = tools();
    const tool = byName['workflow.send_report'];
    const input = tool.parse({ runId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11' });
    await expect(tool.approvalSummary!(input, seller)).resolves.toEqual({
      description: 'Send "Weekly" to your e-mail: Sales were up 10%',
    });
    await tool.run(input, seller);
    expect(port.send).toHaveBeenCalledWith(
      'u1',
      '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
    );
  });

  it('schedules a weekly report or a daily digest with the next run computed, and checks the shape', async () => {
    const { byName, prisma } = tools();
    const tool = byName['automation.schedule'];
    await tool.run(
      tool.parse({ kind: 'weekly_report', weekday: 1, hour: 9 }),
      seller,
    );
    expect(prisma.automation.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      storeId: 's1',
      kind: 'weekly_report',
      weekday: 1,
      hour: 9,
    });
    expect(
      (
        prisma.automation.create.mock.calls[0][0].data.nextRunAt as Date
      ).toISOString(),
    ).toBe('2026-12-07T09:00:00.000Z');
    expect(() => tool.parse({ kind: 'weekly_report', hour: 9 })).toThrow(
      'needs the weekday',
    );
    expect(() =>
      tool.parse({ kind: 'daily_digest', weekday: 1, hour: 9 }),
    ).toThrow('leave the weekday out');
    expect(() => tool.parse({ kind: 'daily_digest', hour: 24 })).toThrow(
      ToolInputError,
    );
    expect(() =>
      tool.parse({ kind: 'daily_digest', hour: 9, userId: 'bob' }),
    ).toThrow(ToolInputError);
    await expect(
      tool.approvalSummary!(
        tool.parse({ kind: 'weekly_report', weekday: 1, hour: 9 }),
        seller,
      ),
    ).resolves.toMatchObject({
      description: expect.stringContaining('every Monday at 09:00 UTC'),
    });
  });

  it('refuses a fourth automation', async () => {
    const { byName } = tools(MAX_AUTOMATIONS);
    const tool = byName['automation.schedule'];
    await expect(
      tool.run(tool.parse({ kind: 'daily_digest', hour: 9 }), seller),
    ).rejects.toThrow('cancel one first');
  });

  it('lists and cancels only the automations of the seller', async () => {
    const { byName, prisma } = tools();
    const listed = (await byName['automation.list'].run({}, seller)) as {
      runs: string;
    }[];
    expect(listed[0].runs).toBe('every Monday at 09:00 UTC');
    expect(prisma.automation.findMany.mock.calls[0][0].where).toEqual({
      userId: 'u1',
    });
    await byName['automation.cancel'].run(
      byName['automation.cancel'].parse({
        automationId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      }),
      seller,
    );
    expect(prisma.automation.deleteMany.mock.calls[0][0].where).toEqual({
      id: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
      userId: 'u1',
    });
    prisma.automation.deleteMany.mockResolvedValue({ count: 0 });
    await expect(
      byName['automation.cancel'].run(
        byName['automation.cancel'].parse({
          automationId: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
        }),
        seller,
      ),
    ).rejects.toThrow('not yours');
  });

  it('keep the text of a report out of the audit log', () => {
    const { byName } = tools();
    expect(
      byName['workflow.send_report'].auditOutput!({ sent: true, to: 'x@y.z' }),
    ).toEqual({ sent: true });
  });
});

describe('AutomationScheduler', () => {
  const NOW = new Date('2026-12-07T09:05:00Z');
  const due = [
    {
      id: 'a1',
      kind: 'weekly_report',
      userId: 'u1',
      weekday: 1,
      hour: 9,
      nextRunAt: new Date('2026-12-07T09:00:00Z'),
    },
  ];

  function build(claimed = 1) {
    const prisma = {
      automation: {
        findMany: jest.fn().mockResolvedValue(due),
        updateMany: jest.fn().mockResolvedValue({ count: claimed }),
      },
    };
    const workflows = { start: jest.fn().mockResolvedValue({}) };
    return {
      prisma,
      workflows,
      scheduler: new AutomationScheduler(prisma as never, workflows as never),
    };
  }

  it('starts each due automation as a scheduled run and moves its next run forward first', async () => {
    const { scheduler, prisma, workflows } = build();
    expect(await scheduler.runDue(NOW)).toBe(1);
    expect(prisma.automation.findMany.mock.calls[0][0].where).toEqual({
      enabled: true,
      nextRunAt: { lte: NOW },
    });
    const claim = prisma.automation.updateMany.mock.calls[0][0];
    expect(claim.where).toEqual({ id: 'a1', nextRunAt: due[0].nextRunAt });
    expect((claim.data.nextRunAt as Date).toISOString()).toBe(
      '2026-12-14T09:00:00.000Z',
    );
    expect(workflows.start).toHaveBeenCalledWith(
      'weekly_report',
      'u1',
      'schedule',
    );
    expect(
      prisma.automation.updateMany.mock.invocationCallOrder[0],
    ).toBeLessThan(workflows.start.mock.invocationCallOrder[0]);
  });

  it('does not start an automation that another tick or server already took', async () => {
    const { scheduler, workflows } = build(0);
    expect(await scheduler.runDue(NOW)).toBe(0);
    expect(workflows.start).not.toHaveBeenCalled();
  });

  it('keeps going when one automation fails to start', async () => {
    const { scheduler, workflows } = build();
    workflows.start.mockRejectedValue(new Error('no store'));
    expect(await scheduler.runDue(NOW)).toBe(0);
  });
});
