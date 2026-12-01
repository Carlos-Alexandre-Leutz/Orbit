import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditRow } from './audit-export';
import { AuditQueryDto, MAX_EXPORT, MAX_PAGE } from './audit-query.dto';

/**
 * Reads the audit trail for an admin (PBI-16). It only reads: the log is append-only (ADR-010). An order is
 * found by the `orderId` a tool recorded in its parameters or result; a user by who acted or who approved.
 */
@Injectable()
export class AuditQueryService {
  constructor(private readonly prisma: PrismaService) {}

  where(query: AuditQueryDto): Prisma.AuditEntryWhereInput {
    const and: Prisma.AuditEntryWhereInput[] = [];
    if (query.orderId) {
      and.push({
        OR: [
          { parameters: { path: ['orderId'], equals: query.orderId } },
          { result: { path: ['orderId'], equals: query.orderId } },
        ],
      });
    }
    if (query.userId) {
      and.push({
        OR: [{ actorId: query.userId }, { approverId: query.userId }],
      });
    }
    if (query.tool) and.push({ tool: query.tool });
    if (query.from || query.to) {
      and.push({
        occurredAt: {
          ...(query.from ? { gte: query.from } : {}),
          ...(query.to ? { lt: query.to } : {}),
        },
      });
    }
    return and.length ? { AND: and } : {};
  }

  /** A page, newest first; `next` is the `after` of the following page, or null at the end. */
  async page(query: AuditQueryDto) {
    const take = Math.min(query.limit ?? 50, MAX_PAGE);
    const rows = await this.prisma.auditEntry.findMany({
      where: this.where(query),
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: take + 1,
      ...(query.after ? { cursor: { id: query.after }, skip: 1 } : {}),
    });
    const items = rows.slice(0, take) as AuditRow[];
    return {
      items,
      next: rows.length > take ? items[items.length - 1]!.id : null,
    };
  }

  /** Everything that matches, oldest first (an investigation reads in order), up to `MAX_EXPORT` rows. */
  async all(query: AuditQueryDto) {
    const rows = await this.prisma.auditEntry.findMany({
      where: this.where(query),
      orderBy: [{ occurredAt: 'asc' }, { id: 'asc' }],
      take: MAX_EXPORT + 1,
    });
    return {
      rows: rows.slice(0, MAX_EXPORT) as AuditRow[],
      truncated: rows.length > MAX_EXPORT,
    };
  }
}
