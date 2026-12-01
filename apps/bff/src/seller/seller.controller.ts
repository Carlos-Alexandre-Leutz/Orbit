import { Body, Controller, Headers, Post } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { callStoreApi } from '../upstream';

export class SellerChatBody {
  @ApiProperty({ maxLength: 2000 })
  message: string;

  @ApiProperty({
    required: false,
    description: 'The last messages of the conversation, kept by the page',
    example: [{ role: 'user', content: 'How are sales this week?' }],
  })
  history?: { role: 'user' | 'assistant'; content: string }[];
}

/** The seller's assistant: the store API checks that the caller is a seller and reads their own store. */
@ApiTags('seller')
@ApiBearerAuth()
@Controller('seller')
export class SellerController {
  constructor(private readonly http: HttpService) {}

  @Post('chat')
  @ApiOperation({
    summary:
      'Ask the assistant about my store or ask it to change something (changes wait for my approval)',
  })
  @ApiResponse({
    status: 201,
    description: 'The answer, its status and the approval waiting, if any',
  })
  @ApiResponse({ status: 403, description: 'Only a seller with a store' })
  @ApiResponse({ status: 429, description: 'Too many questions' })
  chat(
    @Body() body: SellerChatBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'post', '/seller/chat', {
      authorization,
      body,
      fallback: 'The assistant is unavailable',
    });
  }
}
