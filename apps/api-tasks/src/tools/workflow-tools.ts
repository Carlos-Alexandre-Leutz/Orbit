import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { Role } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { nextRun } from '../workflows/schedule';
import { Tool, ToolContext, ToolInputError } from './tool';
import { parseInput } from './tool-input';

const KINDS = ['weekly_report', 'daily_digest'] as const;
type Kind = (typeof KINDS)[number];
export const MAX_AUTOMATIONS = 3;

/** The seam to the workflow service: the tool layer cannot depend on it (it uses the tool executor). */
export class WorkflowPort {
  start?: (
    kind: Kind,
    userId: string,
  ) => Promise<{
    runId: string;
    status: string;
    approvalId: string | null;
    error: string | null;
    draft?: { subject: string; text: string };
  }>;
  send?: (userId: string, runId: string) => Promise<{ to: string }>;
}

class RunNowInput {
  @IsIn(KINDS) kind: Kind;
}
class SendInput {
  @IsUUID() runId: string;
}
class ScheduleInput {
  @IsIn(KINDS) kind: Kind;
  /** 0 is Sunday ... 6 is Saturday; leave it out for a daily one. */
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(6) weekday?: number;
  /** The hour, 0 to 23, in UTC. */
  @Type(() => Number) @IsInt() @Min(0) @Max(23) hour: number;
}
class CancelInput {
  @IsUUID() automationId: string;
}
class NoInput {}

const DAYS = [
  'Sundays',
  'Mondays',
  'Tuesdays',
  'Wednesdays',
  'Thursdays',
  'Fridays',
  'Saturdays',
];
const when = (weekday: number | null, hour: number) =>
  `${weekday === null ? 'every day' : `every ${DAYS[weekday].slice(0, -1)}`} at ${String(hour).padStart(2, '0')}:00 UTC`;

/**
 * The workflow and automation tools (PBI-35). A report is built without a model and sent only after the
 * seller approves the exact message (`workflow.send_report` needs approval); scheduling and cancelling an
 * automation need approval too. `workflow.run_now` only prepares a draft and one approval card, so it does not
 * ask for an approval of its own. Everything is the seller's own, read from the account.
 */
export function createWorkflowTools(deps: {
  port: WorkflowPort;
  prisma: PrismaService;
  now?: () => Date;
}): Tool[] {
  const now = deps.now ?? (() => new Date());
  const storeOf = async (userId: string) => {
    const store = await deps.prisma.store.findUnique({
      where: { ownerId: userId },
      select: { id: true },
    });
    if (!store) throw new ToolInputError('This account has no store');
    return store;
  };

  const runNow: Tool<RunNowInput> = {
    name: 'workflow.run_now',
    description:
      'Builds the weekly sales report or the daily digest of reminders now (sales against the week before, best seller, stock that will run out, paid orders that wait to be shipped, abandoned carts) and prepares the e-mail to the seller. Nothing is sent: the seller gets an approval card with the message.',
    inputSchema: {
      type: 'object',
      properties: { kind: { type: 'string', enum: [...KINDS] } },
      required: ['kind'],
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: true,
    requiresApproval: false,
    parse: (input) => parseInput(RunNowInput, input),
    async run(input, context: ToolContext) {
      if (!deps.port.start)
        return {
          status: 'unavailable',
          message: 'Workflows are not available right now.',
        };
      const run = await deps.port.start(input.kind, context.actor.id);
      return {
        runId: run.runId,
        status: run.status,
        approvalId: run.approvalId,
        error: run.error,
        draft: run.draft,
      };
    },
    auditInput: (input) => ({ kind: input.kind }),
    auditOutput: (output) => {
      const o = output as { runId?: string; status: string };
      return { runId: o.runId ?? null, status: o.status };
    },
  };

  const sendReport: Tool<SendInput> = {
    name: 'workflow.send_report',
    description:
      'Sends the drafted report of a run to the seller. It always waits for the seller to approve the message first.',
    inputSchema: {
      type: 'object',
      properties: { runId: { type: 'string', format: 'uuid' } },
      required: ['runId'],
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: true,
    requiresApproval: true,
    parse: (input) => parseInput(SendInput, input),
    async run(input, context: ToolContext) {
      if (!deps.port.send)
        throw new Error('Workflows are not available right now');
      const sent = await deps.port.send(context.actor.id, input.runId);
      return { sent: true, to: sent.to };
    },
    async approvalSummary(input, context) {
      const run = await deps.prisma.workflowRun.findFirst({
        where: { id: input.runId, userId: context.actor.id },
        select: { kind: true, state: true },
      });
      const draft = (
        run?.state as { draft?: { subject: string; text: string } } | undefined
      )?.draft;
      return {
        description: draft
          ? `Send "${draft.subject}" to your e-mail: ${draft.text.replace(/\s+/g, ' ').slice(0, 220)}`
          : 'Send a report to your e-mail',
      };
    },
    auditInput: (input) => ({ runId: input.runId }),
    auditOutput: () => ({ sent: true }),
  };

  const list: Tool<NoInput> = {
    name: 'automation.list',
    description:
      'The automations the seller scheduled: what runs, when, and when it runs next.',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(NoInput, input ?? {}),
    async run(_input, context: ToolContext) {
      const rows = await deps.prisma.automation.findMany({
        where: { userId: context.actor.id },
        orderBy: { createdAt: 'asc' },
      });
      return rows.map((a) => ({
        id: a.id,
        kind: a.kind,
        runs: when(a.weekday, a.hour),
        enabled: a.enabled,
        nextRunAt: a.nextRunAt,
        lastRunAt: a.lastRunAt,
      }));
    },
    auditInput: () => ({}),
    auditOutput: (output) => ({ automations: (output as unknown[]).length }),
  };

  const schedule: Tool<ScheduleInput> = {
    name: 'automation.schedule',
    description:
      'Schedules the weekly report (give the weekday, 0 Sunday to 6 Saturday, and the hour in UTC) or the daily digest (give only the hour) to run by itself. Each run still waits for the seller to approve the e-mail before it is sent. At most 3 automations.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: [...KINDS] },
        weekday: { type: 'integer', minimum: 0, maximum: 6 },
        hour: { type: 'integer', minimum: 0, maximum: 23 },
      },
      required: ['kind', 'hour'],
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: true,
    requiresApproval: true,
    parse: (input) => {
      const parsed = parseInput(ScheduleInput, input);
      if (parsed.kind === 'weekly_report' && parsed.weekday === undefined) {
        throw new ToolInputError('A weekly report needs the weekday');
      }
      if (parsed.kind === 'daily_digest' && parsed.weekday !== undefined) {
        throw new ToolInputError(
          'A daily digest runs every day: leave the weekday out',
        );
      }
      return parsed;
    },
    async run(input, context: ToolContext) {
      const store = await storeOf(context.actor.id);
      const count = await deps.prisma.automation.count({
        where: { userId: context.actor.id },
      });
      if (count >= MAX_AUTOMATIONS) {
        throw new ToolInputError(
          `You already have ${MAX_AUTOMATIONS} automations: cancel one first`,
        );
      }
      const weekday = input.weekday ?? null;
      const created = await deps.prisma.automation.create({
        data: {
          userId: context.actor.id,
          storeId: store.id,
          kind: input.kind,
          weekday,
          hour: input.hour,
          nextRunAt: nextRun(now(), { weekday, hour: input.hour }),
        },
        select: { id: true, nextRunAt: true },
      });
      return created;
    },
    approvalSummary: (input) =>
      Promise.resolve({
        description: `Run the ${input.kind === 'weekly_report' ? 'weekly report' : 'daily digest'} ${when(input.weekday ?? null, input.hour)}; each e-mail still waits for your approval`,
      }),
    auditInput: (input) => ({
      kind: input.kind,
      weekday: input.weekday ?? null,
      hour: input.hour,
    }),
    auditOutput: (output) => ({ id: (output as { id: string }).id }),
  };

  const cancel: Tool<CancelInput> = {
    name: 'automation.cancel',
    description:
      'Cancels a scheduled automation by its id (list them first to find it).',
    inputSchema: {
      type: 'object',
      properties: { automationId: { type: 'string', format: 'uuid' } },
      required: ['automationId'],
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: true,
    requiresApproval: true,
    parse: (input) => parseInput(CancelInput, input),
    async run(input, context: ToolContext) {
      const { count } = await deps.prisma.automation.deleteMany({
        where: { id: input.automationId, userId: context.actor.id },
      });
      if (count === 0)
        throw new ToolInputError(
          'That automation is not yours or does not exist',
        );
      return { cancelled: true };
    },
    approvalSummary: () =>
      Promise.resolve({ description: 'Cancel a scheduled automation' }),
    auditInput: (input) => ({ automationId: input.automationId }),
    auditOutput: () => ({ cancelled: true }),
  };

  return [runNow, sendReport, list, schedule, cancel] as Tool[];
}
