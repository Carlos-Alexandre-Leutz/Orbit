import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import {
  Chunk,
  chunkHash,
  faqChunks,
  PLATFORM_SCOPE,
  policyChunks,
  productChunk,
} from './chunks';
import { EmbeddingProvider } from './embedding';
import { Hit, KnowledgeRepository } from './knowledge.repository';

export interface Citation {
  /** `product`, `policy` or `faq`. */
  source: string;
  /** The product id, the policy name or the FAQ slug. */
  ref: string;
  title: string;
}

export interface Passage {
  citation: Citation;
  text: string;
  /** Cosine similarity, from -1 to 1; higher is closer. */
  score: number;
}

export interface IngestReport {
  chunks: number;
  embedded: number;
  removed: number;
}

const BATCH = 32;

/**
 * The knowledge of a store assistant: it keeps the store's products and policies and the platform FAQ as
 * embedded chunks, and finds the ones nearest to a question, each with the citation it came from. Anything
 * the answer says that comes from here can be traced to a product, a policy or an FAQ entry.
 */
@Injectable()
export class KnowledgeService {
  constructor(
    private readonly repository: KnowledgeRepository,
    private readonly embeddings: EmbeddingProvider,
    private readonly prisma: PrismaService,
  ) {}

  /** The chunks a store has right now: its active products, its policies and the shared FAQ. */
  async chunksOf(storeId: string): Promise<Chunk[]> {
    const [store, products] = await Promise.all([
      this.prisma.store.findUniqueOrThrow({ where: { id: storeId } }),
      this.prisma.product.findMany({
        where: { storeId, active: true },
        include: { category: { select: { name: true } } },
      }),
    ]);
    return [
      ...products.map((p) => productChunk(storeId, p)),
      ...policyChunks(storeId, store),
      ...faqChunks(),
    ];
  }

  /**
   * Brings the index up to date: embeds what is new or changed (or was made by another embedding model),
   * and removes what no longer exists (a hidden product). A chunk whose text did not change costs nothing.
   */
  async ingest(storeId: string): Promise<IngestReport> {
    const wanted = await this.chunksOf(storeId);
    const stored = await this.repository.list([storeId, PLATFORM_SCOPE]);
    const have = new Map(
      stored.map((s) => [`${s.scope}|${s.source}|${s.sourceRef}`, s]),
    );
    const key = (c: Chunk) => `${c.scope}|${c.source}|${c.sourceRef}`;
    const todo = wanted
      .map((c) => ({ ...c, contentHash: chunkHash(c) }))
      .filter((c) => {
        const found = have.get(key(c));
        return (
          !found ||
          found.contentHash !== c.contentHash ||
          found.embeddingModel !== this.embeddings.id
        );
      });
    for (let i = 0; i < todo.length; i += BATCH) {
      const batch = todo.slice(i, i + BATCH);
      const vectors = await this.embeddings.embed(
        batch.map((c) => `${c.title}\n${c.content}`),
      );
      for (const [n, chunk] of batch.entries()) {
        await this.repository.upsert(chunk, vectors[n]!, this.embeddings.id);
      }
    }
    // What was indexed for this store (not the shared FAQ) and is not wanted any more.
    const wantedKeys = new Set(wanted.map(key));
    const gone = stored.filter(
      (s) =>
        s.scope === storeId &&
        !wantedKeys.has(`${s.scope}|${s.source}|${s.sourceRef}`),
    );
    for (const source of new Set(gone.map((g) => g.source))) {
      await this.repository.remove(
        storeId,
        source,
        gone.filter((g) => g.source === source).map((g) => g.sourceRef),
      );
    }
    return {
      chunks: wanted.length,
      embedded: todo.length,
      removed: gone.length,
    };
  }

  /** Ingests when the store or a product changed after the last index, so a search never reads stale text. */
  async ensureFresh(storeId: string): Promise<void> {
    const [store, newestProduct, stored] = await Promise.all([
      this.prisma.store.findUniqueOrThrow({
        where: { id: storeId },
        select: { updatedAt: true },
      }),
      this.prisma.product.findFirst({
        where: { storeId },
        orderBy: { updatedAt: 'desc' },
        select: { updatedAt: true },
      }),
      this.repository.list([storeId]),
    ]);
    const indexedAt = stored.reduce(
      (latest, s) => (s.updatedAt > latest ? s.updatedAt : latest),
      new Date(0),
    );
    const changedAt = [store.updatedAt, newestProduct?.updatedAt].reduce<Date>(
      (latest, d) => (d && d > latest ? d : latest),
      new Date(0),
    );
    // A hidden product changes `updatedAt` too, so removals are picked up the same way.
    if (stored.length === 0 || changedAt > indexedAt)
      await this.ingest(storeId);
  }

  /** The passages nearest to the question, each with its citation. Only this store's text and the FAQ. */
  async search(storeId: string, query: string, limit = 4): Promise<Passage[]> {
    await this.ensureFresh(storeId);
    const [vector] = await this.embeddings.embed([query]);
    const hits = await this.repository.search(
      [storeId, PLATFORM_SCOPE],
      this.embeddings.id,
      vector!,
      Math.min(Math.max(limit, 1), 8),
    );
    return hits.map(toPassage);
  }
}

function toPassage(hit: Hit): Passage {
  return {
    citation: { source: hit.source, ref: hit.sourceRef, title: hit.title },
    text: hit.content,
    score: Math.round(hit.score * 1000) / 1000,
  };
}
