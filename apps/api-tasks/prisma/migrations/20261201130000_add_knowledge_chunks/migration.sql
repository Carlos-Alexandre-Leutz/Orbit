-- pgvector ships with the database image of the Compose stack (pgvector/pgvector) and with Neon.
CREATE EXTENSION IF NOT EXISTS vector;

-- CreateTable: a piece of text the store assistant can search, with its embedding.
CREATE TABLE "KnowledgeChunk" (
    "id" TEXT NOT NULL,
    "scope" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "sourceRef" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "contentHash" TEXT NOT NULL,
    "embeddingModel" TEXT NOT NULL,
    "embedding" vector(256),
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "KnowledgeChunk_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "KnowledgeChunk_scope_source_sourceRef_key" ON "KnowledgeChunk"("scope", "source", "sourceRef");

-- CreateIndex
CREATE INDEX "KnowledgeChunk_scope_idx" ON "KnowledgeChunk"("scope");

-- Nearest-neighbour search by cosine distance.
CREATE INDEX "KnowledgeChunk_embedding_idx" ON "KnowledgeChunk" USING hnsw ("embedding" vector_cosine_ops);
