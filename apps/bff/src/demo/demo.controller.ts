import { Controller, Post } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { ApiOperation, ApiResponse, ApiTags } from '@nestjs/swagger';
import { callStoreApi } from '../upstream';

/** "Try without signing up": a temporary seller with a store of invented data. Public, and limited by the API. */
@ApiTags('demo')
@Controller('demo')
export class DemoController {
  constructor(private readonly http: HttpService) {}

  @Post('start')
  @ApiOperation({
    summary: 'Start a demo: a temporary seller account with an invented store',
  })
  @ApiResponse({
    status: 201,
    description: 'The session, the store link and when the demo ends',
  })
  @ApiResponse({ status: 429, description: 'Too many demos are starting' })
  @ApiResponse({ status: 503, description: 'The demo is full' })
  start() {
    return callStoreApi(this.http, 'post', '/demo/start', {
      fallback: 'The demo could not be started',
    });
  }
}
