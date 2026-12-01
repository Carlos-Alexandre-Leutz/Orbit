import { BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { MAX_FACTS_PER_USER, normalizeFact, refuseFact } from './fact-policy';

export interface Fact {
  id: string;
  text: string;
  createdAt: Date;
}

/**
 * The long-term memory of one user: short facts the person confirmed. Every method takes the `userId` and
 * works only on that user's rows, so one user can never read, add or remove another's facts. The text of a
 * fact is kept only here: when it is forgotten it goes from this table and from the approval that proposed it,
 * and the audit log never held it (it keeps the length and the id).
 */
@Injectable()
export class MemoryFactsService {
  constructor(private readonly prisma: PrismaService) {}

  list(userId: string): Promise<Fact[]> {
    return this.prisma.memoryFact.findMany({
      where: { userId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, text: true, createdAt: true },
    });
  }

  /** Stores a fact the user confirmed. The same fact twice is stored once. */
  async remember(
    userId: string,
    text: string,
    agent?: string,
  ): Promise<Fact & { created: boolean }> {
    const value = normalizeFact(text);
    const reason = refuseFact(value);
    if (reason) throw new BadRequestException(reason);
    const existing = await this.prisma.memoryFact.findFirst({
      where: { userId, text: value },
      select: { id: true, text: true, createdAt: true },
    });
    if (existing) return { ...existing, created: false };
    const count = await this.prisma.memoryFact.count({ where: { userId } });
    if (count >= MAX_FACTS_PER_USER) {
      throw new BadRequestException(
        `You already have ${MAX_FACTS_PER_USER} remembered facts: forget one first`,
      );
    }
    const fact = await this.prisma.memoryFact.create({
      data: {
        userId,
        text: value,
        source: 'user_confirmed',
        agent: agent ?? null,
      },
      select: { id: true, text: true, createdAt: true },
    });
    return { ...fact, created: true };
  }

  /** Forgets one fact, or all of the user's when `id` is left out. Returns how many were removed. */
  async forget(userId: string, id?: string): Promise<number> {
    const facts = await this.prisma.memoryFact.findMany({
      where: { userId, ...(id ? { id } : {}) },
      select: { id: true, text: true },
    });
    if (facts.length === 0) return 0;
    const { count } = await this.prisma.memoryFact.deleteMany({
      where: { userId, id: { in: facts.map((f) => f.id) } },
    });
    // The approval that proposed a fact holds its text in its input and its summary: take it out too.
    for (const fact of facts) {
      await this.prisma.approval.updateMany({
        where: {
          actorId: userId,
          tool: 'memory.remember',
          input: { path: ['text'], equals: fact.text },
        },
        data: { input: {}, summary: 'Remember a fact (forgotten)' },
      });
    }
    return count;
  }
}
