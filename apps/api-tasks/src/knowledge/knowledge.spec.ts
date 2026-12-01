import 'reflect-metadata';
import { Role } from '@prisma/client';
import { createKnowledgeTools } from '../tools/knowledge-tools';
import { Tool, ToolContext, ToolInputError } from '../tools/tool';
import {
  chunkHash,
  faqChunks,
  PLATFORM_SCOPE,
  policyChunks,
  productChunk,
} from './chunks';
import {
  cosine,
  createEmbeddingProvider,
  EMBEDDING_DIMENSIONS,
  GeminiEmbeddingProvider,
  HashingEmbeddingProvider,
  stem,
  tokenize,
} from './embedding';
import { EVAL_PRODUCTS, EVAL_STORE } from './retrieval-eval';
import { InMemoryKnowledgeRepository } from './knowledge.repository';
import { KnowledgeService } from './knowledge.service';

const hashing = new HashingEmbeddingProvider();

describe('the hashing embedding', () => {
  it('makes unit vectors of the size of the column, the same one every time', async () => {
    const [a, b] = await hashing.embed(['Ceramic mug', 'Ceramic mug']);
    expect(a).toHaveLength(EMBEDDING_DIMENSIONS);
    expect(a).toEqual(b);
    expect(cosine(a!, a!)).toBeCloseTo(1, 6);
  });

  it('puts text that shares words closer than text that does not', async () => {
    const [mug, mugQuestion, kettle] = await hashing.embed([
      'Ceramic mug, dishwasher safe',
      'Is the ceramic mug dishwasher safe?',
      'Stainless steel kettle for tea',
    ]);
    expect(cosine(mug!, mugQuestion!)).toBeGreaterThan(
      cosine(mug!, kettle!) + 0.2,
    );
  });

  it('ignores accents, case and the plural', () => {
    expect(tokenize('Café, CANECAS!')).toEqual(['cafe', 'canecas']);
    expect(stem('mugs')).toBe('mug');
    expect(stem('batteries')).toBe('battery');
    expect(stem('glass')).toBe('glass');
  });

  it('is the offline provider unless Gemini is chosen with a key', () => {
    expect(createEmbeddingProvider({})).toBeInstanceOf(
      HashingEmbeddingProvider,
    );
    expect(
      createEmbeddingProvider({ EMBEDDING_PROVIDER: 'gemini' }),
    ).toBeInstanceOf(HashingEmbeddingProvider);
    expect(
      createEmbeddingProvider({
        EMBEDDING_PROVIDER: 'gemini',
        GEMINI_API_KEY: 'k',
      }),
    ).toBeInstanceOf(GeminiEmbeddingProvider);
  });
});

describe('the Gemini embedding adapter', () => {
  it('asks for the size of the column and scales the answer to unit length', async () => {
    const values = Array.from({ length: EMBEDDING_DIMENSIONS }, () => 2);
    const http = jest
      .fn()
      .mockResolvedValue(
        new Response(JSON.stringify({ embeddings: [{ values }] }), {
          status: 200,
        }),
      );
    const provider = new GeminiEmbeddingProvider(
      'key',
      'gemini-embedding-001',
      http as never,
    );
    const [vector] = await provider.embed(['hello']);
    const [url, init] = http.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('gemini-embedding-001:batchEmbedContents');
    expect(JSON.parse(String(init.body)).requests[0].outputDimensionality).toBe(
      EMBEDDING_DIMENSIONS,
    );
    expect(cosine(vector!, vector!)).toBeCloseTo(1, 6);
    expect(provider.id).toBe('gemini-embedding-001-256');
  });

  it('refuses an error and a shape it does not expect', async () => {
    const bad = (response: Response) =>
      new GeminiEmbeddingProvider(
        'k',
        'm',
        jest.fn().mockResolvedValue(response) as never,
      );
    await expect(
      bad(new Response('{}', { status: 500 })).embed(['a']),
    ).rejects.toThrow('500');
    await expect(
      bad(
        new Response(JSON.stringify({ embeddings: [{ values: [1, 2] }] }), {
          status: 200,
        }),
      ).embed(['a']),
    ).rejects.toThrow('unexpected shape');
  });
});

describe('chunks', () => {
  it('turns a product into text with its price, stock and category', () => {
    const chunk = productChunk('s1', EVAL_PRODUCTS[0]!);
    expect(chunk).toMatchObject({
      scope: 's1',
      source: 'product',
      sourceRef: 'p-mug',
      title: 'Ceramic Mug',
    });
    expect(chunk.content).toContain('$45.00');
    expect(chunk.content).toContain('In stock (12)');
    expect(chunk.content).toContain('Category: Kitchen');
    expect(productChunk('s1', { ...EVAL_PRODUCTS[2]! }).content).toContain(
      'Out of stock',
    );
  });

  it('writes the policies of a store as sentences, leaving out what is empty', () => {
    const chunks = policyChunks('s1', EVAL_STORE);
    expect(chunks.map((c) => c.sourceRef)).toEqual(
      expect.arrayContaining([
        'shipping',
        'delivery',
        'pickup',
        'contact',
        'about',
        'highlights',
      ]),
    );
    expect(chunks.find((c) => c.sourceRef === 'shipping')!.content).toContain(
      'above $200.00 ship for free',
    );
    const bare = policyChunks('s1', {
      ...EVAL_STORE,
      contactEmail: '',
      contactPhone: '',
      description: '',
      tagline: '',
      highlights: [],
      pickupEnabled: false,
    });
    expect(bare.map((c) => c.sourceRef)).toEqual([
      'shipping',
      'delivery',
      'pickup',
    ]);
    expect(bare.find((c) => c.sourceRef === 'pickup')!.content).toContain(
      'does not offer pickup',
    );
  });

  it('shares the FAQ across stores under the platform scope', () => {
    const faq = faqChunks();
    expect(faq.length).toBeGreaterThanOrEqual(6);
    expect(new Set(faq.map((c) => c.scope))).toEqual(new Set([PLATFORM_SCOPE]));
    expect(new Set(faq.map((c) => c.sourceRef)).size).toBe(faq.length);
  });

  it('fingerprints the text, so only a change is embedded again', () => {
    expect(chunkHash({ title: 'a', content: 'b' })).toBe(
      chunkHash({ title: 'a', content: 'b' }),
    );
    expect(chunkHash({ title: 'a', content: 'b' })).not.toBe(
      chunkHash({ title: 'a', content: 'c' }),
    );
  });
});

function world(products = EVAL_PRODUCTS) {
  const state = { products, storeUpdatedAt: new Date('2026-12-01T10:00:00Z') };
  const prisma = {
    store: {
      findUniqueOrThrow: () =>
        Promise.resolve({ ...EVAL_STORE, updatedAt: state.storeUpdatedAt }),
    },
    product: {
      findMany: () =>
        Promise.resolve(
          state.products.map((p) => ({ ...p, storeId: EVAL_STORE.id })),
        ),
      findFirst: () =>
        Promise.resolve({ updatedAt: new Date('2026-12-01T09:00:00Z') }),
    },
  };
  const repository = new InMemoryKnowledgeRepository();
  const embed = jest.spyOn(hashing, 'embed');
  embed.mockClear();
  const service = new KnowledgeService(repository, hashing, prisma as never);
  return { state, repository, service, embed };
}

describe('KnowledgeService', () => {
  it('indexes the products, the policies and the FAQ, and finds a product with its citation', async () => {
    const { service, repository } = world();
    const report = await service.ingest(EVAL_STORE.id);
    expect(report.embedded).toBe(report.chunks);
    expect(repository.rows.size).toBe(report.chunks);
    const [best] = await service.search(
      EVAL_STORE.id,
      'Is the ceramic mug dishwasher safe?',
      3,
    );
    expect(best!.citation).toEqual({
      source: 'product',
      ref: 'p-mug',
      title: 'Ceramic Mug',
    });
    expect(best!.text).toContain('Dishwasher safe');
    expect(best!.score).toBeGreaterThan(0.3);
  });

  it('does not embed again what did not change, and embeds only what did', async () => {
    const { service, state, embed } = world();
    await service.ingest(EVAL_STORE.id);
    embed.mockClear();
    expect(await service.ingest(EVAL_STORE.id)).toMatchObject({
      embedded: 0,
      removed: 0,
    });
    expect(embed).not.toHaveBeenCalled();
    state.products = state.products.map((p) =>
      p.id === 'p-mug' ? { ...p, priceCents: 5000 } : p,
    );
    expect(await service.ingest(EVAL_STORE.id)).toMatchObject({
      embedded: 1,
      removed: 0,
    });
  });

  it('removes the chunk of a product that is hidden', async () => {
    const { service, state, repository } = world();
    await service.ingest(EVAL_STORE.id);
    state.products = state.products.filter((p) => p.id !== 'p-kettle');
    expect(await service.ingest(EVAL_STORE.id)).toMatchObject({ removed: 1 });
    expect(
      [...repository.rows.keys()].some((k) => k.endsWith('p-kettle')),
    ).toBe(false);
    // The shared FAQ is never removed by one store's re-index.
    expect(
      [...repository.rows.keys()].some((k) => k.startsWith('platform|faq')),
    ).toBe(true);
  });

  it('indexes by itself on the first search and when the store changed after the last index', async () => {
    const { service, state, repository } = world();
    await service.search(EVAL_STORE.id, 'shipping');
    expect(repository.rows.size).toBeGreaterThan(0);
    const before = [...repository.rows.values()].find(
      (r) => r.sourceRef === 'p-mug',
    )!.contentHash;
    state.products = state.products.map((p) =>
      p.id === 'p-mug' ? { ...p, description: 'A new text' } : p,
    );
    state.storeUpdatedAt = new Date(Date.now() + 60_000);
    await service.search(EVAL_STORE.id, 'shipping');
    expect(
      [...repository.rows.values()].find((r) => r.sourceRef === 'p-mug')!
        .contentHash,
    ).not.toBe(before);
  });

  it("never returns another store's text, and never a vector made by another model", async () => {
    const { service, repository } = world();
    await service.ingest(EVAL_STORE.id);
    await repository.upsert(
      {
        scope: 'other-store',
        source: 'product',
        sourceRef: 'secret',
        title: 'Ceramic Mug',
        content: 'ceramic mug dishwasher safe',
        contentHash: 'x',
      },
      (await hashing.embed(['ceramic mug dishwasher safe']))[0]!,
      hashing.id,
    );
    await repository.upsert(
      {
        scope: EVAL_STORE.id,
        source: 'product',
        sourceRef: 'old-model',
        title: 'Mug',
        content: 'ceramic mug dishwasher safe',
        contentHash: 'y',
      },
      (await hashing.embed(['ceramic mug dishwasher safe']))[0]!,
      'another-model',
    );
    const hits = await service.search(
      EVAL_STORE.id,
      'ceramic mug dishwasher safe',
      8,
    );
    expect(hits.map((h) => h.citation.ref)).not.toContain('secret');
    expect(hits.map((h) => h.citation.ref)).not.toContain('old-model');
  });
});

describe('store.search_knowledge', () => {
  const visitor: ToolContext = {
    actor: { id: 'visitor:v1', role: Role.CUSTOMER },
    store: { id: 's1', slug: 'loja' },
  };
  const seller: ToolContext = { actor: { id: 'u1', role: Role.SELLER } };

  function tool() {
    const knowledge = {
      search: jest.fn().mockResolvedValue([
        {
          citation: { source: 'policy', ref: 'shipping', title: 'Shipping' },
          text: 'Shipping costs $15.00',
          score: 0.81,
        },
        {
          citation: { source: 'faq', ref: 'invoice', title: 'Invoice' },
          text: 'The store issues it',
          score: 0.4,
        },
      ]),
    };
    const stores = { ofSeller: jest.fn().mockResolvedValue({ id: 's9' }) };
    const t = createKnowledgeTools({ knowledge, stores } as never)[0] as Tool;
    return { t, knowledge, stores };
  }

  it('is a read for a visitor and the seller, and takes no store id', () => {
    const { t } = tool();
    expect(t.roles).toEqual([Role.CUSTOMER, Role.SELLER]);
    expect(t.sideEffect).toBe(false);
    expect(() => t.parse({ query: 'shipping', storeId: 'x' })).toThrow(
      ToolInputError,
    );
    expect(() => t.parse({ query: 'a' })).toThrow(ToolInputError);
  });

  it('searches the store of the link for a visitor and numbers the citations', async () => {
    const { t, knowledge } = tool();
    const out = (await t.run(
      t.parse({ query: 'how much is shipping?' }),
      visitor,
    )) as {
      passages: { cite: number; ref: string }[];
    };
    expect(knowledge.search).toHaveBeenCalledWith(
      's1',
      'how much is shipping?',
      4,
    );
    expect(out.passages.map((p) => [p.cite, p.ref])).toEqual([
      [1, 'shipping'],
      [2, 'invoice'],
    ]);
  });

  it('searches the store of the account for a seller', async () => {
    const { t, knowledge, stores } = tool();
    await t.run(t.parse({ query: 'invoices', limit: 2 }), seller);
    expect(stores.ofSeller).toHaveBeenCalledWith('u1');
    expect(knowledge.search).toHaveBeenCalledWith('s9', 'invoices', 2);
  });

  it('keeps the question out of the audit log and keeps where the answer came from', async () => {
    const { t } = tool();
    const input = t.parse({ query: 'my phone is 48 99999-0000' });
    expect(t.auditInput!(input)).toEqual({ chars: 25, limit: 4 });
    const out = await t.run(input, visitor);
    expect(t.auditOutput!(out)).toEqual({
      passages: [
        { source: 'policy', ref: 'shipping', score: 0.81 },
        { source: 'faq', ref: 'invoice', score: 0.4 },
      ],
    });
  });
});
