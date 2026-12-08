import {
  type Candidate,
  RulesRecommendationEngine,
  type Signal,
} from './recommendations';

const NOW = new Date('2026-12-08T12:00:00Z');
const daysAgo = (days: number) => new Date(NOW.getTime() - days * 86_400_000);
const engine = new RulesRecommendationEngine();

const candidate = (
  id: string,
  categoryId: string,
  priceCents = 1000,
  ageDays = 10,
): Candidate => ({
  id,
  categoryId,
  priceCents,
  createdAt: daysAgo(ageDays),
});
const signal = (
  kind: Signal['kind'],
  categoryId: string,
  ageDays = 0,
  priceCents = 1000,
): Signal => ({ kind, categoryId, priceCents, at: daysAgo(ageDays) });

describe('RulesRecommendationEngine', () => {
  it('has nothing to say without signals', () => {
    expect(
      engine.recommend({
        signals: [],
        candidates: [candidate('a', 'c1')],
        now: NOW,
        limit: 5,
      }),
    ).toEqual([]);
  });

  it('prefers the category of what the shopper bought over what they only looked at', () => {
    const out = engine.recommend({
      signals: [signal('purchase', 'shoes'), signal('view', 'hats')],
      candidates: [candidate('hat', 'hats'), candidate('shoe', 'shoes')],
      now: NOW,
      limit: 5,
    });
    expect(out).toEqual(['shoe', 'hat']);
  });

  it('weighs a cart above a view, and many views of one category add up', () => {
    const cartFirst = engine.recommend({
      signals: [signal('cart', 'a'), signal('view', 'b')],
      candidates: [candidate('pa', 'a'), candidate('pb', 'b')],
      now: NOW,
      limit: 2,
    });
    expect(cartFirst[0]).toBe('pa');
    const viewsWin = engine.recommend({
      signals: [
        signal('cart', 'a'),
        signal('view', 'b'),
        signal('view', 'b'),
        signal('view', 'b'),
        signal('view', 'b'),
      ],
      candidates: [candidate('pa', 'a'), candidate('pb', 'b')],
      now: NOW,
      limit: 2,
    });
    expect(viewsWin[0]).toBe('pb');
  });

  it('lets old signals fade: a recent view beats a purchase from long ago', () => {
    const out = engine.recommend({
      signals: [signal('purchase', 'old', 180), signal('view', 'new', 0)],
      candidates: [candidate('o', 'old'), candidate('n', 'new')],
      now: NOW,
      limit: 2,
    });
    expect(out[0]).toBe('n');
  });

  it('never suggests a category the shopper has shown no sign of', () => {
    const out = engine.recommend({
      signals: [signal('view', 'a')],
      candidates: [candidate('pa', 'a'), candidate('pz', 'z')],
      now: NOW,
      limit: 5,
    });
    expect(out).toEqual(['pa']);
  });

  it('breaks a tie by the price closest to what the shopper looks at, then the newest', () => {
    const byPrice = engine.recommend({
      signals: [signal('view', 'a', 0, 1000)],
      candidates: [candidate('far', 'a', 9000), candidate('near', 'a', 1100)],
      now: NOW,
      limit: 2,
    });
    expect(byPrice).toEqual(['near', 'far']);
    const byDate = engine.recommend({
      signals: [signal('view', 'a')],
      candidates: [
        candidate('old', 'a', 1000, 30),
        candidate('new', 'a', 1000, 1),
      ],
      now: NOW,
      limit: 2,
    });
    expect(byDate).toEqual(['new', 'old']);
  });

  it('stops at the limit', () => {
    const out = engine.recommend({
      signals: [signal('view', 'a')],
      candidates: [
        candidate('1', 'a'),
        candidate('2', 'a'),
        candidate('3', 'a'),
      ],
      now: NOW,
      limit: 2,
    });
    expect(out).toHaveLength(2);
  });
});

/**
 * An offline comparison on made-up shoppers, to be read with care. Each shopper likes one category (90% of
 * what they buy comes from it, the rest is chosen at random) and the last purchase is hidden: the question is
 * how often it is among the 10 products suggested from the earlier history, against the best-sellers
 * baseline that shows everyone the same 10 products. The made-up data is built to give the rule a signal to
 * find, so this checks the mechanics and is NOT evidence about real shoppers. The numbers are printed, not
 * asserted, because they depend on the made-up data.
 */
describe('offline comparison with the best-sellers baseline', () => {
  function random(seed: number) {
    let state = seed;
    return () => {
      state = (state * 1664525 + 1013904223) % 4294967296;
      return state / 4294967296;
    };
  }

  it('reports the hit rate of the rule and of the baseline on made-up shoppers', () => {
    const rand = random(42);
    const categories = ['c0', 'c1', 'c2', 'c3', 'c4', 'c5'];
    const products: Candidate[] = Array.from({ length: 120 }, (_, i) => ({
      id: `p${i}`,
      categoryId: categories[i % categories.length],
      priceCents: 500 + Math.floor(rand() * 5000),
      createdAt: daysAgo(Math.floor(rand() * 200)),
    }));
    // Popularity is uneven, so the baseline has something to find as well.
    const popularity = new Map(products.map((p) => [p.id, rand() ** 3]));
    const pickProduct = (preferred: string) => {
      const pool =
        rand() < 0.9
          ? products.filter((p) => p.categoryId === preferred)
          : products;
      return pool[Math.floor(rand() * pool.length)];
    };
    const baseline = [...products]
      .sort((a, b) => popularity.get(b.id)! - popularity.get(a.id)!)
      .slice(0, 10)
      .map((p) => p.id);

    let shoppers = 0;
    let ruleHits = 0;
    let baselineHits = 0;
    for (let s = 0; s < 300; s++) {
      const preferred = categories[Math.floor(rand() * categories.length)];
      const history = Array.from({ length: 6 }, () => pickProduct(preferred));
      const hidden = history.pop()!;
      const seenIds = new Set(history.map((p) => p.id));
      const signals: Signal[] = history.map((p, i) => ({
        kind: i % 2 === 0 ? 'purchase' : 'view',
        categoryId: p.categoryId,
        priceCents: p.priceCents,
        at: daysAgo(history.length - i),
      }));
      const suggested = engine.recommend({
        signals,
        candidates: products.filter((p) => !seenIds.has(p.id)),
        now: NOW,
        limit: 10,
      });
      shoppers++;
      if (suggested.includes(hidden.id)) ruleHits++;
      if (baseline.includes(hidden.id)) baselineHits++;
    }
    const rule = ruleHits / shoppers;
    const base = baselineHits / shoppers;
    console.log(
      `offline comparison on made-up shoppers: rule ${rule.toFixed(2)}, best sellers ${base.toFixed(2)} (hit rate at 10)`,
    );
    expect(rule).toBeGreaterThanOrEqual(0);
    expect(rule).toBeLessThanOrEqual(1);
    expect(base).toBeGreaterThanOrEqual(0);
    expect(base).toBeLessThanOrEqual(1);
  });
});
