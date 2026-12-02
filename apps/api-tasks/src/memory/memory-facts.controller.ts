import {
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Req,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { Auth } from '../auth/roles.decorator';
import { AuditService } from '../audit/audit.service';
import { MemoryFactsService } from './memory-facts.service';

/**
 * What the assistant remembers about the signed-in user, and the way to forget it without going through
 * the assistant. Forgetting is audited with how many facts went, never with what they said.
 */
@Controller('memory/facts')
@Auth()
export class MemoryFactsController {
  constructor(
    private readonly facts: MemoryFactsService,
    private readonly audit: AuditService,
  ) {}

  @Get()
  list(@Req() request: AuthenticatedRequest) {
    return this.facts.list(request.user.id);
  }

  @Delete()
  @HttpCode(200)
  async forgetAll(@Req() request: AuthenticatedRequest) {
    return this.forget(request, undefined);
  }

  @Delete(':id')
  @HttpCode(200)
  async forgetOne(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.forget(request, id);
  }

  private async forget(request: AuthenticatedRequest, id: string | undefined) {
    const removed = await this.facts.forget(request.user.id, id);
    await this.audit.record({
      actorId: request.user.id,
      actorRole: request.user.role,
      tool: 'memory.forget',
      parameters: { factId: id ?? null, all: !id },
      result: { removed },
      outcome: 'SUCCESS',
    });
    return { removed };
  }
}
