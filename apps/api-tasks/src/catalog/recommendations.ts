/**
 * Picks products for one shopper in one store from what that shopper did there. It is a plain rule, not a
 * model: every signal votes for the category of its product, stronger signals vote more, and old ones fade.
 * It sits behind `RecommendationEngine` so a trained model can replace it without touching the callers.
 * Only data of one store and one shopper goes in; nothing here knows about other stores.
 */
export type SignalKind = 'purchase' | 'cart' | 'view';

/** What each kind of signal is worth (a starting point, to be measured). */
export const SIGNAL_WEIGHT: Record<SignalKind, number> = {
  purchase: 5,
  cart: 3,
  view: 1,
};

/** A signal loses half of its weight after this many days. */
export const HALF_LIFE_DAYS = 30;

export interface Signal {
  kind: SignalKind;
  categoryId: string;
  priceCents: number;
  at: Date;
}

export interface Candidate {
  id: string;
  categoryId: string;
  priceCents: number;
  createdAt: Date;
}

export interface RecommendationInput {
  signals: Signal[];
  candidates: Candidate[];
  now: Date;
  limit: number;
}

/** Nest injection token: an interface does not exist at run time, so the engine is asked for by this. */
export const RECOMMENDATION_ENGINE = Symbol('RECOMMENDATION_ENGINE');

export interface RecommendationEngine {
  /** The ids of the best candidates for this shopper, best first; empty when there is nothing to go on. */
  recommend(input: RecommendationInput): string[];
}

const DAY_MS = 24 * 60 * 60 * 1000;

export class RulesRecommendationEngine implements RecommendationEngine {
  recommend({ signals, candidates, now, limit }: RecommendationInput) {
    const affinity = new Map<string, number>();
    let weightSum = 0;
    let logPriceSum = 0;
    for (const signal of signals) {
      const ageDays = Math.max(0, now.getTime() - signal.at.getTime()) / DAY_MS;
      const weight =
        SIGNAL_WEIGHT[signal.kind] * Math.pow(0.5, ageDays / HALF_LIFE_DAYS);
      affinity.set(
        signal.categoryId,
        (affinity.get(signal.categoryId) ?? 0) + weight,
      );
      weightSum += weight;
      logPriceSum += weight * Math.log(Math.max(1, signal.priceCents));
    }
    if (weightSum === 0) return [];
    const usualPrice = logPriceSum / weightSum;
    return candidates
      .map((candidate) => {
        const liked = affinity.get(candidate.categoryId) ?? 0;
        // A price close to what the shopper usually looks at counts a little more (within a factor of four).
        const distance = Math.abs(
          Math.log(Math.max(1, candidate.priceCents)) - usualPrice,
        );
        const closeness = Math.max(0, 1 - distance / Math.log(4));
        return { candidate, score: liked * (1 + 0.25 * closeness) };
      })
      .filter((entry) => entry.score > 0)
      .sort(
        (a, b) =>
          b.score - a.score ||
          b.candidate.createdAt.getTime() - a.candidate.createdAt.getTime() ||
          a.candidate.id.localeCompare(b.candidate.id),
      )
      .slice(0, limit)
      .map((entry) => entry.candidate.id);
  }
}
