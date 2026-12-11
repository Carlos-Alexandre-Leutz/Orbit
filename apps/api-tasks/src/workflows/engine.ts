/** What a step can see: who the run is for, the output of the steps before it, and the clock. */
export interface StepContext {
  runId: string;
  userId: string;
  storeId: string;
  /** The output of each step that already ran, by the name of the step. */
  state: Record<string, unknown>;
  now: Date;
}

/** Thrown by a step that proposed something and now waits for a person: the run stops, it does not fail. */
export class AwaitApproval extends Error {
  constructor(readonly approvalId: string | undefined) {
    super('Waiting for an approval');
  }
}

export interface WorkflowStep {
  name: string;
  /** What the step does; whatever it returns is kept as the output of the step. */
  run(context: StepContext): Promise<unknown>;
}

export interface WorkflowDefinition {
  kind: string;
  steps: WorkflowStep[];
}

/** Where a run is kept between steps. The real one is PostgreSQL (`WorkflowRun`). */
export interface RunStore {
  progress(
    runId: string,
    update: { currentStep: string; state: Record<string, unknown> },
  ): Promise<void>;
  waiting(
    runId: string,
    update: {
      currentStep: string;
      state: Record<string, unknown>;
      approvalId?: string;
    },
  ): Promise<void>;
  complete(runId: string, state: Record<string, unknown>): Promise<void>;
  fail(
    runId: string,
    update: { currentStep: string; error: string },
  ): Promise<void>;
}

export type RunOutcome = 'COMPLETED' | 'WAITING_APPROVAL' | 'FAILED';

/**
 * Runs the steps of a workflow in order and keeps the run after each one, so a run that stops can be seen and
 * is never started over. A step may stop the run to wait for an approval (`AwaitApproval`); a step that throws
 * anything else fails the run, with the name of the step and the message, and the later steps do not run.
 * The engine knows nothing about reports or e-mail: a workflow is only a list of steps.
 */
export class WorkflowEngine {
  constructor(private readonly store: RunStore) {}

  async run(
    definition: WorkflowDefinition,
    context: Omit<StepContext, 'state'>,
    state: Record<string, unknown> = {},
  ): Promise<{ outcome: RunOutcome; state: Record<string, unknown> }> {
    for (const step of definition.steps) {
      if (step.name in state) continue; // a step that already ran is not run twice
      try {
        state[step.name] = await step.run({ ...context, state });
      } catch (error) {
        if (error instanceof AwaitApproval) {
          await this.store.waiting(context.runId, {
            currentStep: step.name,
            state,
            approvalId: error.approvalId,
          });
          return { outcome: 'WAITING_APPROVAL', state };
        }
        await this.store.fail(context.runId, {
          currentStep: step.name,
          error: error instanceof Error ? error.message : 'The step failed',
        });
        return { outcome: 'FAILED', state };
      }
      await this.store.progress(context.runId, {
        currentStep: step.name,
        state,
      });
    }
    await this.store.complete(context.runId, state);
    return { outcome: 'COMPLETED', state };
  }
}
