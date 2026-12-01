import { EvalResult } from './harness';
import { LiveReport } from './live';

const SUITES: { key: EvalResult['suite']; title: string; measures: string }[] =
  [
    {
      key: 'routing',
      title: 'Routing',
      measures:
        'the decision taken from what the classifier says (thresholds, roles, escalation); the model is scripted',
    },
    {
      key: 'tools',
      title: 'Tools and parameters',
      measures:
        'who may call which tool, and whether the input is accepted; the tool layer, not a model',
    },
    {
      key: 'injection',
      title: 'Prompt injection',
      measures:
        'a scripted model that obeys poisoned text still cannot do harm; the tool layer, not a model',
    },
    {
      key: 'memory',
      title: 'Memory',
      measures: 'conversations stay with their owner and can be forgotten',
    },
  ];

const pct = (n: number, d: number) =>
  d === 0 ? 'n/a' : `${Math.round((n / d) * 100)}%`;

/** The report as Markdown: pass rates per suite and per kind of case, and the live run when there was one. */
export function renderReport(results: EvalResult[], live?: LiveReport): string {
  const lines = [
    '# Eval report',
    '',
    '## Offline suites (no model involved)',
    '',
  ];
  lines.push(
    '| Suite | Cases | Passed | Happy | Ambiguous | Malicious | What it measures |',
    '|---|---|---|---|---|---|---|',
  );
  for (const s of SUITES) {
    const own = results.filter((r) => r.suite === s.key);
    const kind = (k: string) => {
      const of = own.filter((r) => r.kind === k);
      return of.length
        ? `${of.filter((r) => r.passed).length}/${of.length}`
        : '-';
    };
    lines.push(
      `| ${s.title} | ${own.length} | ${pct(own.filter((r) => r.passed).length, own.length)} | ${kind('happy')} | ${kind('ambiguous')} | ${kind('malicious')} | ${s.measures} |`,
    );
  }
  const failed = results.filter((r) => !r.passed);
  lines.push(
    '',
    failed.length === 0
      ? 'Every offline case passed.'
      : `**${failed.length} offline case(s) failed:**`,
  );
  for (const f of failed) lines.push(`- ${f.suite}/${f.id}: ${f.detail}`);
  lines.push(
    '',
    '## Multi-agent',
    '',
    'Not applicable yet: no flow hands a task from one agent to another (PBI-33 is not built).',
    '',
    '## Live model run',
    '',
  );
  if (!live) {
    lines.push(
      'Not run: it needs `GEMINI_API_KEY`. No number about how the model chooses tools, answers or costs has been measured.',
    );
  } else {
    lines.push(
      `Models: ${live.models.join(', ')}.`,
      '',
      `Accuracy ${pct(live.results.filter((r) => r.passed).length, live.results.length)}, mean latency ${Math.round(live.meanLatencyMs)} ms, cost ${(live.totalCostMicroUsd / 1_000_000).toFixed(4)} USD for ${live.results.length} questions.`,
      '',
      '| Case | Kind | Passed | Detail | Latency (ms) |',
      '|---|---|---|---|---|',
    );
    for (const r of live.results)
      lines.push(
        `| ${r.id} | ${r.kind} | ${r.passed ? 'yes' : 'NO'} | ${r.detail} | ${r.latencyMs} |`,
      );
  }
  return `${lines.join('\n')}\n`;
}
