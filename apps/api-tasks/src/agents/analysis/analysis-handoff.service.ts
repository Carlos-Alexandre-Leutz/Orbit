import { Injectable, OnModuleInit } from '@nestjs/common';
import { Role } from '@prisma/client';
import { HandoffPort, HandoffRequest } from '../../tools/handoff-tools';
import { AgentLoop } from '../agent-loop';
import { ANALYSIS_AGENT } from './analysis-agent';

/** The task as the analyst reads it: the task and the structured facts, nothing from the seller's chat. */
export function analysisBrief(
  request: Pick<HandoffRequest, 'task' | 'productIds' | 'days'>,
): string {
  return [
    `Task: ${request.task}`,
    request.productIds.length > 0
      ? `Products to look at (ids): ${request.productIds.join(', ')}`
      : '',
    request.days ? `Period to look at: the last ${request.days} days` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

/**
 * Runs the analyst for a handoff. The analyst is its own agent loop, with its own prompt, its own (read only)
 * tool list, a smaller step budget and a lower cost cap, run as the same seller on the same store.
 */
@Injectable()
export class AnalysisHandoff implements OnModuleInit {
  constructor(
    private readonly loop: AgentLoop,
    private readonly port: HandoffPort,
  ) {}

  onModuleInit() {
    this.port.run = async (request) => {
      const result = await this.loop.run({
        agent: ANALYSIS_AGENT,
        actor: { id: request.userId, role: Role.SELLER },
        store: request.store,
        message: analysisBrief(request),
        handoffDepth: request.depth,
        // An analysis is a smaller job than a chat: fewer steps and a lower cost cap.
        limits: { maxSteps: 5, maxCostMicroUsd: 30_000 },
      });
      return {
        status: result.status,
        message: result.message,
        steps: result.steps,
        costMicroUsd: result.costMicroUsd,
        promptVersion: ANALYSIS_AGENT.promptVersion,
      };
    };
  }
}
