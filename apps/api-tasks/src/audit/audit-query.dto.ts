import { Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from 'class-validator';

export const MAX_PAGE = 200;
export const MAX_EXPORT = 5000;

/** What an admin may filter the audit trail by: an order, a user (who acted or who approved), a tool, a period. */
export class AuditQueryDto {
  @IsOptional() @IsUUID() orderId?: string;
  @IsOptional() @IsUUID() userId?: string;
  @IsOptional() @IsString() @MaxLength(80) tool?: string;
  /** From this moment on (inclusive), an ISO date or date and time. */
  @IsOptional() @Type(() => Date) @IsDate() from?: Date;
  /** Until this moment (exclusive). */
  @IsOptional() @Type(() => Date) @IsDate() to?: Date;
  /** The `id` of the last entry of the page before, to read the next page. */
  @IsOptional() @IsUUID() after?: string;
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PAGE)
  limit?: number;
}

export class AuditExportDto extends AuditQueryDto {
  @IsOptional() @IsIn(['json', 'csv']) format?: 'json' | 'csv';
}
