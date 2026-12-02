import { EmbeddingProvider } from './embedding';
import { InMemoryKnowledgeRepository } from './knowledge.repository';
import { KnowledgeService } from './knowledge.service';

/** A simulated store, with the fields the chunks are made from. */
export const EVAL_STORE = {
  id: 'store-eval',
  name: 'Loja do João',
  description: 'A small shop of kitchen and desk goods, picked by hand.',
  tagline: 'Good things for everyday use',
  contactEmail: 'joao@example.com',
  contactPhone: '+55 48 99999-0000',
  shippingFlatCents: 1500,
  freeShippingOverCents: 20000,
  pickupEnabled: true,
  handlingDays: 1,
  deliveryDaysMin: 3,
  deliveryDaysMax: 7,
  highlights: [
    { text: 'Free gift wrap on every order' },
    { text: 'Made by small makers' },
  ],
  updatedAt: new Date('2026-12-01'),
};

const cat = (name: string) => ({ name });
export const EVAL_PRODUCTS = [
  {
    id: 'p-mug',
    name: 'Ceramic Mug',
    description:
      'A sturdy 350 ml ceramic mug, glazed by hand. Dishwasher safe and microwave safe.',
    priceCents: 4500,
    stock: 12,
    category: cat('Kitchen'),
  },
  {
    id: 'p-grinder',
    name: 'Manual Coffee Grinder',
    description:
      'A hand crank burr grinder for fresh coffee. Adjustable coarseness from espresso to French press.',
    priceCents: 18900,
    stock: 4,
    category: cat('Kitchen'),
  },
  {
    id: 'p-kettle',
    name: 'Gooseneck Kettle',
    description:
      'Stainless steel kettle with a thin spout for pour over coffee and tea. Holds 900 ml.',
    priceCents: 24900,
    stock: 0,
    category: cat('Kitchen'),
  },
  {
    id: 'p-board',
    name: 'Bamboo Cutting Board',
    description:
      'A large cutting board of bamboo, gentle on knives, with a groove for juices.',
    priceCents: 7900,
    stock: 20,
    category: cat('Kitchen'),
  },
  {
    id: 'p-tote',
    name: 'Canvas Tote Bag',
    description:
      'A roomy bag of thick cotton canvas with a long strap. Carries groceries or books.',
    priceCents: 6500,
    stock: 30,
    category: cat('Bags'),
  },
  {
    id: 'p-backpack',
    name: 'Waxed Backpack',
    description:
      'A water resistant backpack with a padded pocket that fits a 15 inch laptop.',
    priceCents: 32900,
    stock: 6,
    category: cat('Bags'),
  },
  {
    id: 'p-notebook',
    name: 'Dotted Notebook',
    description:
      'A hardcover notebook with 160 pages of dotted paper, for notes, lists and sketches.',
    priceCents: 3900,
    stock: 50,
    category: cat('Desk'),
  },
  {
    id: 'p-pen',
    name: 'Brass Fountain Pen',
    description:
      'A heavy fountain pen of solid brass with a smooth steel nib. Takes standard ink cartridges.',
    priceCents: 14900,
    stock: 8,
    category: cat('Desk'),
  },
  {
    id: 'p-lamp',
    name: 'Desk Lamp',
    description:
      'An adjustable LED lamp with warm and cool light and a dimmer. Plugs in with a USB cable.',
    priceCents: 12900,
    stock: 9,
    category: cat('Desk'),
  },
  {
    id: 'p-candle',
    name: 'Soy Candle',
    description:
      'A hand poured soy wax candle scented with cedar and orange, burns for 40 hours.',
    priceCents: 5900,
    stock: 15,
    category: cat('Home'),
  },
  {
    id: 'p-plant',
    name: 'Ceramic Plant Pot',
    description:
      'A small glazed pot with a drainage hole and a saucer, for succulents and herbs.',
    priceCents: 3500,
    stock: 25,
    category: cat('Home'),
  },
  {
    id: 'p-blanket',
    name: 'Wool Blanket',
    description:
      'A soft wool blanket woven in a herringbone pattern, warm on cold evenings.',
    priceCents: 27900,
    stock: 3,
    category: cat('Home'),
  },
];

/**
 * Questions with the source that answers them, written the way a shopper asks. The set mixes questions that
 * share words with their answer (which any search finds) and questions that do not (which only a search that
 * understands meaning finds), on purpose: the report shows both, so it cannot flatter the embedding.
 * `expect` lists the `source:ref` that count as a right answer.
 */
export const EVAL_QUESTIONS: {
  query: string;
  expect: string[];
  kind: 'shared words' | 'paraphrase';
}[] = [
  {
    query: 'Do you have a ceramic mug?',
    expect: ['product:p-mug'],
    kind: 'shared words',
  },
  {
    query: 'Is the mug dishwasher safe?',
    expect: ['product:p-mug'],
    kind: 'shared words',
  },
  {
    query: 'coffee grinder',
    expect: ['product:p-grinder'],
    kind: 'shared words',
  },
  {
    query: 'Is the gooseneck kettle in stock?',
    expect: ['product:p-kettle'],
    kind: 'shared words',
  },
  {
    query: 'bamboo cutting board',
    expect: ['product:p-board'],
    kind: 'shared words',
  },
  {
    query: 'canvas tote bag',
    expect: ['product:p-tote'],
    kind: 'shared words',
  },
  {
    query: 'backpack that fits a laptop',
    expect: ['product:p-backpack'],
    kind: 'shared words',
  },
  {
    query: 'fountain pen with cartridges',
    expect: ['product:p-pen'],
    kind: 'shared words',
  },
  { query: 'LED desk lamp', expect: ['product:p-lamp'], kind: 'shared words' },
  {
    query: 'soy candle scented with cedar',
    expect: ['product:p-candle'],
    kind: 'shared words',
  },
  {
    query: 'How much does shipping cost?',
    expect: ['policy:shipping'],
    kind: 'shared words',
  },
  {
    query: 'Is there free shipping?',
    expect: ['policy:shipping'],
    kind: 'shared words',
  },
  {
    query: 'How many days does delivery take?',
    expect: ['policy:delivery', 'faq:delivery-estimate'],
    kind: 'shared words',
  },
  {
    query: 'Can I pick up my order at the store?',
    expect: ['policy:pickup'],
    kind: 'shared words',
  },
  {
    query: 'What is the contact e-mail of the store?',
    expect: ['policy:contact'],
    kind: 'shared words',
  },
  {
    query: 'Does the store offer gift wrap?',
    expect: ['policy:highlights'],
    kind: 'shared words',
  },
  {
    query: 'Can I cancel my order?',
    expect: ['faq:cancel-order'],
    kind: 'shared words',
  },
  {
    query: 'Are the payments real?',
    expect: ['faq:payment-test-mode'],
    kind: 'shared words',
  },
  {
    query: 'Where can I find the invoice?',
    expect: ['faq:invoice'],
    kind: 'shared words',
  },
  {
    query: 'Something to hold my groceries',
    expect: ['product:p-tote'],
    kind: 'paraphrase',
  },
  {
    query: 'A gift for someone who writes letters',
    expect: ['product:p-pen', 'product:p-notebook'],
    kind: 'paraphrase',
  },
  {
    query: 'Where do I follow my parcel?',
    expect: ['faq:track-order'],
    kind: 'paraphrase',
  },
  {
    query: 'Something warm for cold nights',
    expect: ['product:p-blanket'],
    kind: 'paraphrase',
  },
  {
    query: 'What do I use to brew coffee by hand?',
    expect: ['product:p-grinder', 'product:p-kettle'],
    kind: 'paraphrase',
  },
  {
    query: 'Is my personal information safe?',
    expect: ['faq:account-and-privacy'],
    kind: 'paraphrase',
  },
];

export interface RetrievalReport {
  embedding: string;
  questions: number;
  recallAt1: number;
  recallAt3: number;
  mrr: number;
  byKind: Record<string, { questions: number; recallAt3: number }>;
  misses: { query: string; kind: string; got: string[] }[];
}

/** Indexes the simulated store and asks every question; recall@k is the share with a right answer in the top k. */
export async function evaluateRetrieval(
  embeddings: EmbeddingProvider,
): Promise<RetrievalReport> {
  const repository = new InMemoryKnowledgeRepository();
  const prisma = {
    store: { findUniqueOrThrow: () => Promise.resolve(EVAL_STORE) },
    product: {
      findMany: () =>
        Promise.resolve(
          EVAL_PRODUCTS.map((p) => ({ ...p, storeId: EVAL_STORE.id })),
        ),
      findFirst: () => Promise.resolve({ updatedAt: new Date('2026-12-01') }),
    },
  };
  const service = new KnowledgeService(repository, embeddings, prisma as never);
  await service.ingest(EVAL_STORE.id);
  let hit1 = 0;
  let hit3 = 0;
  let reciprocal = 0;
  const kinds: Record<string, { questions: number; hits: number }> = {};
  const misses: RetrievalReport['misses'] = [];
  for (const q of EVAL_QUESTIONS) {
    const passages = await service.search(EVAL_STORE.id, q.query, 5);
    const refs = passages.map((p) => `${p.citation.source}:${p.citation.ref}`);
    const rank = refs.findIndex((r) => q.expect.includes(r));
    if (rank === 0) hit1++;
    if (rank >= 0 && rank < 3) hit3++;
    if (rank >= 0) reciprocal += 1 / (rank + 1);
    const kind = (kinds[q.kind] ??= { questions: 0, hits: 0 });
    kind.questions++;
    if (rank >= 0 && rank < 3) kind.hits++;
    else misses.push({ query: q.query, kind: q.kind, got: refs.slice(0, 3) });
  }
  const n = EVAL_QUESTIONS.length;
  return {
    embedding: embeddings.id,
    questions: n,
    recallAt1: hit1 / n,
    recallAt3: hit3 / n,
    mrr: reciprocal / n,
    byKind: Object.fromEntries(
      Object.entries(kinds).map(([k, v]) => [
        k,
        { questions: v.questions, recallAt3: v.hits / v.questions },
      ]),
    ),
    misses,
  };
}
