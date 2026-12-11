import {
  Body,
  Controller,
  Get,
  NotFoundException,
  Param,
  Post,
  Put,
  Query,
  Req,
  Res,
} from '@nestjs/common';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { AuditExportDto, AuditQueryDto } from '../audit/audit-query.dto';
import { toCsv } from '../audit/audit-export';
import { AuditQueryService } from '../audit/audit-query.service';
import { AuditService } from '../audit/audit.service';
import { Auth } from '../auth/roles.decorator';
import { ExecutionViewService } from '../observability/execution-view.service';
import { adminPath } from './admin-path';
import { AdminService } from './admin.service';
import { LlmLogsService } from './llm-logs.service';
import {
  RecordPaymentDto,
  SetPriceDto,
  SuspendStoreDto,
} from './dto/admin.dto';

/** The Orbit owner's area. Every route needs an ADMIN session, checked here and never only in the site. */
@Controller(adminPath() ?? 'unavailable')
@Auth('ADMIN')
export class AdminController {
  constructor(
    private readonly admin: AdminService,
    private readonly auditQuery: AuditQueryService,
    private readonly audit: AuditService,
    private readonly executions: ExecutionViewService,
    private readonly llmLogs: LlmLogsService,
  ) {}

  @Get('overview')
  overview() {
    return this.admin.overview();
  }

  @Get('plans')
  plans() {
    return this.admin.listPlans();
  }

  @Put('plans/:id')
  setPrice(
    @Req() request: AuthenticatedRequest,
    @Param('id') id: string,
    @Body() body: SetPriceDto,
  ) {
    return this.admin.setPlanPrice(request.user.id, id, body.priceCents);
  }

  @Get('stores')
  stores(@Query('q') q?: string) {
    return this.admin.listStores(q);
  }

  @Get('stores/:slug')
  store(@Param('slug') slug: string) {
    return this.admin.storeDetail(slug);
  }

  @Post('stores/:slug/record-payment')
  recordPayment(
    @Req() request: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() body: RecordPaymentDto,
  ) {
    return this.admin.recordPayment(
      request.user.id,
      slug,
      body.months,
      body.note,
    );
  }

  @Post('stores/:slug/suspend')
  suspend(
    @Req() request: AuthenticatedRequest,
    @Param('slug') slug: string,
    @Body() body: SuspendStoreDto,
  ) {
    return this.admin.suspend(request.user.id, slug, body.reason);
  }

  @Post('stores/:slug/reactivate')
  reactivate(
    @Req() request: AuthenticatedRequest,
    @Param('slug') slug: string,
  ) {
    return this.admin.reactivate(request.user.id, slug);
  }

  /** The audit trail by order, user, tool and period, a page at a time. */
  @Get('audit')
  auditPage(@Query() query: AuditQueryDto) {
    return this.auditQuery.page(query);
  }

  /**
   * The same trail as a file, JSON or CSV, oldest first. Taking the evidence out is itself an audited act:
   * who took what is written to the log before the file is sent.
   */
  @Get('audit/export')
  async auditExport(
    @Req() request: AuthenticatedRequest,
    @Query() query: AuditExportDto,
    @Res({ passthrough: true }) response: Response,
  ) {
    const { format = 'json', ...filters } = query;
    const { rows, truncated } = await this.auditQuery.all(filters);
    await this.audit.record({
      actorId: request.user.id,
      actorRole: request.user.role,
      tool: 'admin.audit_export',
      parameters: {
        format,
        orderId: filters.orderId ?? null,
        userId: filters.userId ?? null,
        tool: filters.tool ?? null,
        from: filters.from?.toISOString() ?? null,
        to: filters.to?.toISOString() ?? null,
      },
      result: { rows: rows.length, truncated },
      outcome: 'SUCCESS',
    });
    response.setHeader('X-Audit-Truncated', String(truncated));
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="audit-trail.${format}"`,
    );
    if (format === 'csv') {
      response.setHeader('Content-Type', 'text/csv; charset=utf-8');
      return toCsv(rows);
    }
    return rows;
  }

  /** The latest model calls, with the error of the failed ones and how often each error happened today. */
  @Get('logs/llm')
  llmCalls(@Query('outcome') outcome?: string, @Query('limit') limit?: string) {
    return this.llmLogs.recent({
      outcome:
        outcome === 'SUCCESS' || outcome === 'FAILURE' ? outcome : undefined,
      limit: Number(limit) || undefined,
    });
  }

  /** The latest requests whose trace was kept. */
  @Get('traces')
  traces(@Query('limit') limit?: string) {
    return this.executions.recent(Number(limit) || 50);
  }

  /** One execution, step by step: the request, the model calls, the tool calls and the totals. */
  @Get('traces/:correlationId')
  async trace(@Param('correlationId') correlationId: string) {
    const view = await this.executions.build(correlationId);
    if (!view) throw new NotFoundException('No trace for this id');
    return view;
  }
}
