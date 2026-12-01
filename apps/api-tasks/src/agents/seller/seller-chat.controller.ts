import { Body, Controller, Post, Req } from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
  ValidateNested,
} from 'class-validator';
import type { AuthenticatedRequest } from '../../auth/authenticated-user';
import { Auth } from '../../auth/roles.decorator';
import { SellerChatService } from './seller-chat.service';

class HistoryMessage {
  @IsIn(['user', 'assistant']) role: 'user' | 'assistant';
  @IsString() @MaxLength(2000) content: string;
}

export class SellerChatDto {
  @IsString() @MinLength(1) @MaxLength(2000) message: string;
  /** The last messages of this conversation, kept by the page. */
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(10)
  @ValidateNested({ each: true })
  @Type(() => HistoryMessage)
  history?: HistoryMessage[];
}

/** For the signed-in seller only; the store is the seller's own. */
@Controller('seller')
export class SellerChatController {
  constructor(private readonly chat: SellerChatService) {}

  @Post('chat')
  @Auth('SELLER')
  ask(@Req() request: AuthenticatedRequest, @Body() dto: SellerChatDto) {
    return this.chat.ask(request.user.id, dto);
  }
}
