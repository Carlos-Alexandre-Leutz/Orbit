import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { Chunk } from './chunks';
import { cosine } from './embedding';

export interface StoredChunk {
  scope: string;
  source: string;
  sourceRef: string;
  contentHash: string;
  embeddingModel: string;
  updatedAt: Date;
}

export interface Hit {
  source: string;
  sourceRef: string;
  title: string;
  content: string;
  score: number;
}

/** Where chunks and their vectors are kept. The real one is PostgreSQL with pgvector. */
export abstract class KnowledgeRepository {
  /** What is indexed for these scopes, without the vectors. */
  abstract list(scopes: string[]): Promise<StoredChunk[]>;
  abstract upsert(
    chunk: Chunk & { contentHash: string },
    embedding: number[],
    embeddingModel: string,
  ): Promise<void>;
  abstract remove(scope: string, source: string, refs: string[]): Promise<void>;
  /** The chunks nearest to the query vector, best first, among these scopes and made by this model. */
  abstract search(
    scopes: string[],
    embeddingModel: string,
    query: number[],
    limit: number,
  ): Promise<Hit[]>;
}

const literal = (vector: number[]) => `[${vector.join(',')}]`;

@Injectable()
export class PgKnowledgeRepository extends KnowledgeRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  list(scopes: string[]): Promise<StoredChunk[]> {
    return this.prisma.knowledgeChunk.findMany({
      where: { scope: { in: scopes } },
      select: {
        scope: true,
        source: true,
        sourceRef: true,
        contentHash: true,
        embeddingModel: true,
        updatedAt: true,
      },
    });
  }

  async upsert(
    chunk: Chunk & { contentHash: string },
    embedding: number[],
    embeddingModel: string,
  ): Promise<void> {
    await this.prisma.$executeRaw`
      INSERT INTO "KnowledgeChunk"
        ("id", "scope", "source", "sourceRef", "title", "content", "contentHash", "embeddingModel", "embedding", "updatedAt")
      VALUES
        (${randomUUID()}, ${chunk.scope}, ${chunk.source}, ${chunk.sourceRef}, ${chunk.title}, ${chunk.content},
         ${chunk.contentHash}, ${embeddingModel}, ${literal(embedding)}::vector, NOW())
      ON CONFLICT ("scope", "source", "sourceRef") DO UPDATE SET
        "title" = EXCLUDED."title",
        "content" = EXCLUDED."content",
        "contentHash" = EXCLUDED."contentHash",
        "embeddingModel" = EXCLUDED."embeddingModel",
        "embedding" = EXCLUDED."embedding",
        "updatedAt" = NOW()`;
  }

  async remove(scope: string, source: string, refs: string[]): Promise<void> {
    if (refs.length === 0) return;
    await this.prisma.knowledgeChunk.deleteMany({
      where: { scope, source, sourceRef: { in: refs } },
    });
  }

  search(
    scopes: string[],
    embeddingModel: string,
    query: number[],
    limit: number,
  ): Promise<Hit[]> {
    // `<=>` is the cosine distance, so `1 - distance` is the similarity: 1 for the same direction.
    return this.prisma.$queryRaw<Hit[]>(Prisma.sql`
      SELECT "source", "sourceRef", "title", "content",
             1 - ("embedding" <=> ${literal(query)}::vector) AS "score"
      FROM "KnowledgeChunk"
      WHERE "scope" = ANY(${scopes}::text[]) AND "embeddingModel" = ${embeddingModel}
      ORDER BY "embedding" <=> ${literal(query)}::vector
      LIMIT ${limit}`);
  }
}

/** The same thing in memory, for tests and for the retrieval report. It compares vectors the way pgvector does. */
export class InMemoryKnowledgeRepository extends KnowledgeRepository {
  readonly rows = new Map<
    string,
    Chunk & {
      contentHash: string;
      embedding: number[];
      embeddingModel: string;
      updatedAt: Date;
    }
  >();

  private key = (scope: string, source: string, ref: string) =>
    `${scope}|${source}|${ref}`;

  list(scopes: string[]): Promise<StoredChunk[]> {
    return Promise.resolve(
      [...this.rows.values()]
        .filter((r) => scopes.includes(r.scope))
        .map((r) => ({
          scope: r.scope,
          source: r.source,
          sourceRef: r.sourceRef,
          contentHash: r.contentHash,
          embeddingModel: r.embeddingModel,
          updatedAt: r.updatedAt,
        })),
    );
  }

  upsert(
    chunk: Chunk & { contentHash: string },
    embedding: number[],
    embeddingModel: string,
  ) {
    this.rows.set(this.key(chunk.scope, chunk.source, chunk.sourceRef), {
      ...chunk,
      embedding,
      embeddingModel,
      updatedAt: new Date(),
    });
    return Promise.resolve();
  }

  remove(scope: string, source: string, refs: string[]) {
    for (const ref of refs) this.rows.delete(this.key(scope, source, ref));
    return Promise.resolve();
  }

  search(
    scopes: string[],
    embeddingModel: string,
    query: number[],
    limit: number,
  ) {
    return Promise.resolve(
      [...this.rows.values()]
        .filter(
          (r) =>
            scopes.includes(r.scope) && r.embeddingModel === embeddingModel,
        )
        .map((r) => ({
          source: r.source,
          sourceRef: r.sourceRef,
          title: r.title,
          content: r.content,
          score: cosine(query, r.embedding),
        }))
        .sort((a, b) => b.score - a.score)
        .slice(0, limit),
    );
  }
}
