import { Injectable, Logger } from '@nestjs/common';
import { Prisma, Role } from '@prisma/client';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { StoresService } from '../stores/stores.service';
import { ToolExecutor } from '../tools/tool-executor';
import {
  AwaitApproval,
  RunStore,
  StepContext,
  WorkflowDefinition,
  WorkflowEngine,
} from './engine';
import {
  Analysis,
  analyze,
  draftReport,
  ReportData,
  STALLED_AFTER_DAYS,
} from './report';

export type WorkflowKind = 'weekly_report' | 'daily_digest';
export const WORKFLOW_KINDS: WorkflowKind[] = ['weekly_report', 'daily_digest'];

const DAY = 86_400_000;

/** Keeps a run in PostgreSQL after every step. */
@Injectable()
export class PrismaRunStore implements RunStore {
  constructor(private readonly prisma: PrismaService) {}

  async progress(
    runId: string,
    u: { currentStep: string; state: Record<string, unknown> },
  ) {
    await this.prisma.workflowRun.update({
      where: { id: runId },
      data: {
        currentStep: u.currentStep,
        state: u.state as Prisma.InputJsonValue,
      },
    });
  }
  async waiting(
    runId: string,
    u: {
      currentStep: string;
      state: Record<string, unknown>;
      approvalId?: string;
    },
  ) {
    await this.prisma.workflowRun.update({
      where: { id: runId },
      data: {
        status: 'WAITING_APPROVAL',
        currentStep: u.currentStep,
        state: u.state as Prisma.InputJsonValue,
        approvalId: u.approvalId ?? null,
      },
    });
  }
  async complete(runId: string, state: Record<string, unknown>) {
    await this.prisma.workflowRun.update({
      where: { id: runId },
      data: { status: 'COMPLETED', state: state as Prisma.InputJsonValue },
    });
  }
  async fail(runId: string, u: { currentStep: string; error: string }) {
    await this.prisma.workflowRun.update({
      where: { id: runId },
      data: {
        status: 'FAILED',
        currentStep: u.currentStep,
        error: u.error.slice(0, 300),
      },
    });
  }
}

/**
 * Starts the workflows of the seller's store (PBI-35): a weekly report and a daily digest of reminders. Both
 * are the same five steps, because what differs is only what the draft says:
 *
 *   query    reads the numbers from the database (sales, stock, paid orders that wait, abandoned carts)
 *   analyze  plain arithmetic: week against week, the best seller, the reminders
 *   draft    writes the message
 *   send     proposes `workflow.send_report`, and the run WAITS for the seller to approve it
 *
 * Nothing leaves the system before that approval, and no model is involved, so a run costs nothing.
 */
@Injectable()
export class WorkflowService {
  private readonly logger = new Logger(WorkflowService.name);
  private readonly engine: WorkflowEngine;

  constructor(
    private readonly prisma: PrismaService,
    private readonly stores: StoresService,
    private readonly executor: ToolExecutor,
    private readonly mail: MailService,
    runs: PrismaRunStore,
  ) {
    this.engine = new WorkflowEngine(runs);
  }

  definition(kind: WorkflowKind): WorkflowDefinition {
    return {
      kind,
      steps: [
        { name: 'query', run: (c) => this.query(c) },
        {
          name: 'analyze',
          run: (c) => Promise.resolve(analyze(c.state.query as ReportData)),
        },
        {
          name: 'draft',
          run: async (c) => {
            const store = await this.stores.ofSeller(c.userId);
            return draftReport(store.name, c.state.analyze as Analysis, kind);
          },
        },
        { name: 'send', run: (c) => this.propose(c) },
      ],
    };
  }

  /** Starts a run now. It ends waiting for the seller's approval (or fails, or, with nothing to say, completes). */
  async start(
    kind: WorkflowKind,
    userId: string,
    trigger: 'manual' | 'schedule',
  ) {
    const store = await this.stores.ofSeller(userId);
    const run = await this.prisma.workflowRun.create({
      data: { userId, storeId: store.id, kind, trigger, currentStep: 'query' },
    });
    const { outcome, state } = await this.engine.run(this.definition(kind), {
      runId: run.id,
      userId,
      storeId: store.id,
      now: new Date(),
    });
    const stored = await this.prisma.workflowRun.findUnique({
      where: { id: run.id },
      select: { approvalId: true, error: true },
    });
    return {
      runId: run.id,
      status: outcome,
      approvalId: stored?.approvalId ?? null,
      error: stored?.error ?? null,
      draft: state.draft as { subject: string; text: string } | undefined,
    };
  }

  /** The "query" step. */
  private async query(c: StepContext): Promise<ReportData> {
    const sales = await this.stores.salesOf(c.userId, 14);
    const stock = await this.stores.stockOf(c.userId);
    const stalledBefore = new Date(c.now.getTime() - STALLED_AFTER_DAYS * DAY);
    const stalled = await this.prisma.order.findMany({
      where: {
        storeId: c.storeId,
        status: 'PAID',
        paidAt: { lte: stalledBefore },
      },
      select: { id: true, paidAt: true, totalCents: true },
      orderBy: { paidAt: 'asc' },
      take: 50,
    });
    const carts = await this.prisma.cart.findMany({
      where: {
        storeId: c.storeId,
        updatedAt: { lte: new Date(c.now.getTime() - DAY) },
        items: { some: {} },
      },
      select: {
        items: {
          select: { quantity: true, product: { select: { priceCents: true } } },
        },
      },
      take: 200,
    });
    return {
      byDay: sales.byDay,
      topProducts: sales.topProducts.map((p) => ({
        name: p.name,
        units: p.units,
        revenueCents: p.revenueCents,
      })),
      stock: stock.items.map((p) => ({
        name: p.name,
        stock: p.stock,
        daysOfStock: p.daysLeft,
      })),
      stalledOrders: stalled.map((o) => ({
        id: o.id,
        daysWaiting: Math.floor(
          (c.now.getTime() - (o.paidAt as Date).getTime()) / DAY,
        ),
        totalCents: o.totalCents,
      })),
      abandonedCarts: {
        carts: carts.length,
        valueCents: carts.reduce(
          (sum, cart) =>
            sum +
            cart.items.reduce(
              (s, i) => s + i.quantity * i.product.priceCents,
              0,
            ),
          0,
        ),
      },
    };
  }

  /** The "send" step: ask for the approval of `workflow.send_report`; the run waits for it. */
  private async propose(c: StepContext): Promise<never> {
    const result = await this.executor.execute(
      'workflow.send_report',
      { runId: c.runId },
      {
        actor: { id: c.userId, role: Role.SELLER },
        idempotencyKey: `workflow-${c.runId}`,
        agent: 'workflow',
        store: undefined,
      },
    );
    if (!result.ok && result.error.code === 'APPROVAL_REQUIRED') {
      throw new AwaitApproval(result.error.approvalId);
    }
    throw new Error(
      result.ok
        ? 'The report was sent without an approval'
        : result.error.message,
    );
  }

  /** Sends the drafted message of a run to the seller's e-mail. Called by `workflow.send_report` once approved. */
  async send(userId: string, runId: string) {
    const run = await this.prisma.workflowRun.findFirst({
      where: { id: runId, userId },
      select: { state: true, status: true },
    });
    if (!run) throw new Error('That run does not exist');
    const draft = (run.state as { draft?: { subject: string; text: string } })
      .draft;
    if (!draft) throw new Error('That run has no draft to send');
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { email: true },
    });
    await this.mail.sendText(user.email, draft.subject, draft.text);
    await this.prisma.workflowRun.update({
      where: { id: runId },
      data: { status: 'COMPLETED', approvalId: null },
    });
    return { to: user.email };
  }

  /** The runs of a seller, newest first. */
  recent(userId: string, limit = 10) {
    return this.prisma.workflowRun.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: limit,
      select: {
        id: true,
        kind: true,
        trigger: true,
        status: true,
        currentStep: true,
        createdAt: true,
      },
    });
  }
}
