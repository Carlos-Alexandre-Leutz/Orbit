import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Put,
  Query,
  Res,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ApiExcludeController } from '@nestjs/swagger';
import { callStoreApi } from '../upstream';
import { adminPath } from './admin-path';

const BASE = `/${adminPath()}`;

/** The Orbit owner's area; the store API checks that the session belongs to an admin on every call. */
// Left out of the public API docs: its address is a secret.
@ApiExcludeController()
@Controller(adminPath() ?? 'unavailable')
export class AdminController {
  constructor(private readonly http: HttpService) {}

  @Get('overview')
  overview(@Headers('authorization') authorization?: string) {
    return callStoreApi(this.http, 'get', `${BASE}/overview`, {
      authorization,
      fallback: 'Could not load the overview',
    });
  }

  @Get('plans')
  plans(@Headers('authorization') authorization?: string) {
    return callStoreApi(this.http, 'get', `${BASE}/plans`, {
      authorization,
      fallback: 'Could not load the plans',
    });
  }

  @Put('plans/:id')
  setPrice(
    @Param('id') id: string,
    @Body() body: { priceCents: number },
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'put',
      `${BASE}/plans/${encodeURIComponent(id)}`,
      { authorization, body, fallback: 'Could not save the price' },
    );
  }

  @Get('stores')
  stores(
    @Query('q') q?: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'get', `${BASE}/stores`, {
      authorization,
      query: q ? { q } : undefined,
      fallback: 'Could not list the stores',
    });
  }

  @Get('stores/:slug')
  store(
    @Param('slug') slug: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'get',
      `${BASE}/stores/${encodeURIComponent(slug)}`,
      { authorization, fallback: 'Could not load the store' },
    );
  }

  @Post('stores/:slug/record-payment')
  recordPayment(
    @Param('slug') slug: string,
    @Body() body: { months?: number; note?: string },
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'post',
      `${BASE}/stores/${encodeURIComponent(slug)}/record-payment`,
      { authorization, body, fallback: 'Could not record the payment' },
    );
  }

  @Post('stores/:slug/suspend')
  suspend(
    @Param('slug') slug: string,
    @Body() body: { reason: string },
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'post',
      `${BASE}/stores/${encodeURIComponent(slug)}/suspend`,
      { authorization, body, fallback: 'Could not suspend the store' },
    );
  }

  @Post('stores/:slug/reactivate')
  reactivate(
    @Param('slug') slug: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'post',
      `${BASE}/stores/${encodeURIComponent(slug)}/reactivate`,
      { authorization, body: {}, fallback: 'Could not reactivate the store' },
    );
  }

  @Get('audit')
  audit(
    @Query() query: Record<string, string>,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'get', `${BASE}/audit`, {
      authorization,
      query,
      fallback: 'Could not load the audit trail',
    });
  }

  /** The audit trail as a file; the store API sets the format and the name, and the BFF keeps them. */
  @Get('audit/export')
  async auditExport(
    @Query() query: Record<string, string>,
    @Res({ passthrough: true })
    response: { setHeader(name: string, value: string): void },
    @Headers('authorization') authorization?: string,
  ) {
    const csv = query.format === 'csv';
    response.setHeader(
      'Content-Disposition',
      `attachment; filename="audit-trail.${csv ? 'csv' : 'json'}"`,
    );
    if (csv) response.setHeader('Content-Type', 'text/csv; charset=utf-8');
    return callStoreApi(this.http, 'get', `${BASE}/audit/export`, {
      authorization,
      query,
      fallback: 'Could not export the audit trail',
    });
  }

  @Get('logs/llm')
  llmLogs(
    @Query() query: Record<string, string>,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'get', `${BASE}/logs/llm`, {
      authorization,
      query,
      fallback: 'Could not load the model logs',
    });
  }

  @Get('traces')
  traces(
    @Query('limit') limit?: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'get', `${BASE}/traces`, {
      authorization,
      query: { limit },
      fallback: 'Could not load the traces',
    });
  }

  @Get('traces/:correlationId')
  trace(
    @Param('correlationId') correlationId: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'get',
      `${BASE}/traces/${encodeURIComponent(correlationId)}`,
      { authorization, fallback: 'Could not load the trace' },
    );
  }
}
