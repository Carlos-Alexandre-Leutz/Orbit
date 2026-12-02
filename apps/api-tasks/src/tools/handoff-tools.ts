import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Role } from '@prisma/client';
import { Tool, ToolContext, ToolInputError } from './tool';
import { parseInput } from './tool-input';

/** What the analyst is given: the task and a few structured facts. Never the conversation of the seller. */
export interface HandoffRequest {
  userId: string;
  store: { id: string; slug: string };
  task: string;
  productIds: string[];
  days: number | null;
  /** How many handoffs deep this one is; the first one is depth 1. */
  depth: number;
}

export interface HandoffOutcome {
  status: string;
  message: string;
  steps: number;
  costMicroUsd: number;
  promptVersion?: string;
}

/**
 * The seam between the tools and the agents. The tool layer cannot depend on the agent loop (the loop depends on
 * the tools), so the agents module plugs the runner in when the application starts.
 */
export class HandoffPort {
  run?: (request: HandoffRequest) => Promise<HandoffOutcome>;
}

export const MAX_HANDOFF_DEPTH = 1;

class HandoffInput {
  @IsString() @MinLength(5) @MaxLength(500) task: string;
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(5)
  @IsUUID('all', { each: true })
  productIds?: string[];
  @IsOptional() @Type(() => Number) @IsInt() @Min(1) @Max(90) days?: number;
}

/**
 * `agent.handoff_analysis`: the seller's assistant gives a question that needs analysis to the analyst agent
 * and gets its findings back. What crosses is explicit: the task, up to five product ids and a number of days,
 * never the chat. The analyst runs as the same seller, with the tools of `ANALYSIS_TOOLS` (all reads), and the
 * handoff cannot be nested: an analysis never starts another one.
 */
export function createHandoffTools(deps: {
  port: HandoffPort;
  stores: { ofSeller(userId: string): Promise<{ id: string; slug: string }> };
}): Tool[] {
  const analysis: Tool<HandoffInput> = {
    name: 'agent.handoff_analysis',
    description:
      'Hands a question that needs analysis (sales trends, a forecast, a restock check, comparing products, delivery times) to the analyst agent and returns its findings. Give a clear task in one or two sentences; add the product ids and the number of days it should look at when you know them. The analyst only reads: it cannot change the store.',
    inputSchema: {
      type: 'object',
      properties: {
        task: { type: 'string', minLength: 5, maxLength: 500 },
        productIds: {
          type: 'array',
          items: { type: 'string', format: 'uuid' },
          maxItems: 5,
        },
        days: { type: 'integer', minimum: 1, maximum: 90 },
      },
      required: ['task'],
      additionalProperties: false,
    },
    roles: [Role.SELLER],
    sideEffect: false,
    requiresApproval: false,
    parse: (input) => parseInput(HandoffInput, input),
    async run(input, context: ToolContext) {
      const depth = (context.handoffDepth ?? 0) + 1;
      if (depth > MAX_HANDOFF_DEPTH) {
        throw new ToolInputError('An analysis cannot start another handoff');
      }
      if (!deps.port.run) {
        return {
          status: 'unavailable',
          message: 'The analyst is not available right now.',
        };
      }
      const store = await deps.stores.ofSeller(context.actor.id);
      const outcome = await deps.port.run({
        userId: context.actor.id,
        store,
        task: input.task,
        productIds: input.productIds ?? [],
        days: input.days ?? null,
        depth,
      });
      return { handedOffTo: 'analysis_agent', ...outcome };
    },
    // The audit log keeps the size of the task and what the analyst cost, not the task.
    auditInput: (input) => ({
      chars: input.task.length,
      products: input.productIds?.length ?? 0,
      days: input.days ?? null,
    }),
    auditOutput: (output) => {
      const o = output as {
        status: string;
        steps?: number;
        costMicroUsd?: number;
        promptVersion?: string;
      };
      return {
        status: o.status,
        steps: o.steps ?? null,
        costMicroUsd: o.costMicroUsd ?? null,
        promptVersion: o.promptVersion ?? null,
      };
    },
  };
  return [analysis] as Tool[];
}
