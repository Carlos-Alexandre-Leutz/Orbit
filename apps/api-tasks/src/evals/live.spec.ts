import { GeminiLlmProvider } from '../llm/gemini-llm.provider';
import { llmModels } from '../llm/llm-provider.factory';
import { renderReport } from './report';
import { runAll } from './harness';
import { runLive } from './live';

const key = process.env['GEMINI_API_KEY']?.trim();

/**
 * Runs the questions against the real model. Without `GEMINI_API_KEY` this whole block is skipped, so the
 * suite stays green and the report says the live run did not happen. With a key, it fails when the accuracy
 * falls below `MIN_ACCURACY` (the bar of the gate on a prompt change).
 */
const MIN_ACCURACY = Number(process.env['EVAL_MIN_ACCURACY']) || 0.7;

(key ? describe : describe.skip)('the live eval against the real model', () => {
  it('chooses tools well enough, and writes the report', async () => {
    const live = await runLive(new GeminiLlmProvider(key!), llmModels());
    console.log(renderReport(await runAll(), live));
    expect(live.accuracy).toBeGreaterThanOrEqual(MIN_ACCURACY);
  }, 600_000);
});
