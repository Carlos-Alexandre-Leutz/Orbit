import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { DAY_MS, retentionRules } from './retention-policy';

export interface RetentionReport {
  anonymousAccounts: number;
  passwordResetTokens: number;
  toolRuns: number;
  approvals: number;
  llmCalls: number;
  productViews: number;
}

/**
 * The expiration job: it applies the retention table (`retention-policy.ts`) to the database. Every step
 * only removes rows past their date, so running it twice, or from two servers at once, does no harm.
 */
@Injectable()
export class RetentionService {
  private readonly logger = new Logger(RetentionService.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(
    now: Date = new Date(),
    env: NodeJS.ProcessEnv = process.env,
  ): Promise<RetentionReport> {
    const rules = retentionRules(env);
    const before = (rule: string) =>
      new Date(now.getTime() - (rules[rule].days ?? 0) * DAY_MS);

    const anonymousAccounts = await this.prisma.user.deleteMany({
      where: {
        isAnonymous: true,
        expiresAt: { lt: now },
        // An account with orders is a record of a sale and is kept.
        orders: { none: {} },
      },
    });
    const passwordResetTokens = await this.prisma.user.updateMany({
      where: { passwordResetExpires: { lt: now } },
      data: { passwordResetToken: null, passwordResetExpires: null },
    });
    const toolRuns = await this.prisma.toolRun.deleteMany({
      where: {
        // A run that is still going is never removed.
        status: { in: ['COMPLETED', 'FAILED'] },
        updatedAt: { lt: before('toolRuns') },
      },
    });
    const approvals = await this.prisma.approval.deleteMany({
      where: {
        status: { not: 'PENDING' },
        createdAt: { lt: before('approvals') },
      },
    });
    const llmCalls = await this.prisma.llmCall.deleteMany({
      where: { createdAt: { lt: before('llmCalls') } },
    });
    const productViews = await this.prisma.productView.deleteMany({
      where: { createdAt: { lt: before('productViews') } },
    });

    const report = {
      anonymousAccounts: anonymousAccounts.count,
      passwordResetTokens: passwordResetTokens.count,
      toolRuns: toolRuns.count,
      approvals: approvals.count,
      llmCalls: llmCalls.count,
      productViews: productViews.count,
    };
    this.logger.log(`Retention run: ${JSON.stringify(report)}`);
    return report;
  }
}
