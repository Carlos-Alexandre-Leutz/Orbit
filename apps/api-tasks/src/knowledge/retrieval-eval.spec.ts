import { HashingEmbeddingProvider } from './embedding';
import { evaluateRetrieval } from './retrieval-eval';

describe('retrieval quality of the hashing embedding', () => {
  it('measures recall and MRR on the questions, and prints them when asked', async () => {
    const report = await evaluateRetrieval(new HashingEmbeddingProvider());
    if (process.env['PRINT_RETRIEVAL_REPORT']) {
      console.log(JSON.stringify(report, null, 2));
    }
    expect(report.questions).toBeGreaterThanOrEqual(20);
    // Questions that share words with their answer are found: this is a lexical search, and a good one.
    expect(report.byKind['shared words']!.recallAt3).toBeGreaterThanOrEqual(
      0.85,
    );
    expect(report.recallAt3).toBeGreaterThanOrEqual(0.7);
    expect(report.mrr).toBeGreaterThan(0.6);
    // The questions with no words in common are where a lexical search is weaker than a semantic one. The
    // test records that it is, so nobody mistakes this embedding for one that understands meaning.
    expect(report.byKind['paraphrase']!.recallAt3).toBeLessThan(
      report.byKind['shared words']!.recallAt3,
    );
  });
});
