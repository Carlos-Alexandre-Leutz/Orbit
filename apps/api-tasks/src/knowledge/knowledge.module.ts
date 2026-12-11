import { Global, Module } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { createEmbeddingProvider, EmbeddingProvider } from './embedding';
import {
  KnowledgeRepository,
  PgKnowledgeRepository,
} from './knowledge.repository';
import { KnowledgeService } from './knowledge.service';

@Global()
@Module({
  providers: [
    { provide: EmbeddingProvider, useFactory: () => createEmbeddingProvider() },
    { provide: KnowledgeRepository, useClass: PgKnowledgeRepository },
    {
      provide: KnowledgeService,
      inject: [KnowledgeRepository, EmbeddingProvider, PrismaService],
      useFactory: (
        repository: KnowledgeRepository,
        embeddings: EmbeddingProvider,
        prisma: PrismaService,
      ) => new KnowledgeService(repository, embeddings, prisma),
    },
  ],
  exports: [KnowledgeService],
})
export class KnowledgeModule {}
