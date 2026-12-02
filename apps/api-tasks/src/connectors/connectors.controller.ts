import {
  BadRequestException,
  Body,
  Controller,
  Post,
  Req,
} from '@nestjs/common';
import { IsString, MaxLength } from 'class-validator';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { Auth } from '../auth/roles.decorator';
import { AuditService } from '../audit/audit.service';
import { MAX_CSV_BYTES, CsvError } from './csv-connector';
import { ProductImportService } from './product-import.service';

export class CsvBody {
  @IsString() @MaxLength(MAX_CSV_BYTES) csv: string;
}

/** Import products from a spreadsheet exported as CSV into the seller's own store. */
@Controller('connectors/csv/products')
@Auth('SELLER')
export class ConnectorsController {
  constructor(
    private readonly imports: ProductImportService,
    private readonly audit: AuditService,
  ) {}

  /** Reads and checks the file and says what an import would do. Nothing is written. */
  @Post('preview')
  preview(@Body() body: CsvBody) {
    try {
      return this.imports.previewCsv(body.csv);
    } catch (error) {
      if (error instanceof CsvError)
        throw new BadRequestException(error.message);
      throw error;
    }
  }

  @Post('import')
  async import(@Req() request: AuthenticatedRequest, @Body() body: CsvBody) {
    let result;
    try {
      result = await this.imports.importCsv(request.user.id, body.csv);
    } catch (error) {
      if (error instanceof CsvError)
        throw new BadRequestException(error.message);
      throw error;
    }
    // The log keeps how many products came in and how many did not, not what the file said.
    await this.audit.record({
      actorId: request.user.id,
      actorRole: request.user.role,
      tool: 'connectors.csv_import_products',
      parameters: { bytes: Buffer.byteLength(body.csv) },
      result: { created: result.created, failed: result.failed.length },
      outcome: 'SUCCESS',
    });
    return result;
  }
}
