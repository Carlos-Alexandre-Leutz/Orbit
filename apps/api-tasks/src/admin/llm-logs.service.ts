import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

const MAX_LIMIT = 200;

export interface LlmLogQuery {
  outcome?: 'SUCCESS' | 'FAILURE';
  limit?: number;
}

/**
 * The model calls as the Orbit owner reads them: the latest ones, with the error of a failed call, and how
 * often each error happened in the last day. Only the error message is shown, never a prompt.
 */
@Injectable()
export class LlmLogsService {
  constructor(private readonly prisma: PrismaService) {}

  async recent({ outcome, limit }: LlmLogQuery) {
    const take = Math.min(Math.max(limit || 50, 1), MAX_LIMIT);
    const since = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const [items, failures, total] = await Promise.all([
      this.prisma.llmCall.findMany({
        where: outcome ? { outcome } : undefined,
        orderBy: { createdAt: 'desc' },
        take,
      }),
      this.prisma.llmCall.groupBy({
        by: ['model', 'error'],
        where: { outcome: 'FAILURE', createdAt: { gte: since } },
        _count: { _all: true },
        orderBy: { _count: { id: 'desc' } },
        take: 10,
      }),
      this.prisma.llmCall.count({ where: { createdAt: { gte: since } } }),
    ]);
    return {
      items,
      last24h: {
        calls: total,
        failuresByError: failures.map((f) => ({
          model: f.model,
          error: f.error,
          count: f._count._all,
        })),
      },
    };
  }
}
