import { Body, Controller, Headers, Post } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiTags,
} from '@nestjs/swagger';
import { callStoreApi } from '../upstream';

export class CsvBody {
  @ApiProperty({
    maxLength: 200000,
    description: 'The spreadsheet exported as CSV (header line first)',
  })
  csv: string;
}

/** Import products from a spreadsheet; the store API checks that the caller is a seller and uses their store. */
@ApiTags('connectors')
@ApiBearerAuth()
@Controller('connectors/csv/products')
export class ConnectorsController {
  constructor(private readonly http: HttpService) {}

  @Post('preview')
  @ApiOperation({ summary: 'Check a CSV of products without importing it' })
  preview(
    @Body() body: CsvBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'post', '/connectors/csv/products/preview', {
      authorization,
      body,
      fallback: 'Could not read the file',
    });
  }

  @Post('import')
  @ApiOperation({ summary: 'Import the valid rows of a CSV of products' })
  import(
    @Body() body: CsvBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'post', '/connectors/csv/products/import', {
      authorization,
      body,
      fallback: 'Could not import the file',
    });
  }
}
