import { Module } from '@nestjs/common';
import { CatalogModule } from '../catalog/catalog.module';
import { StoresModule } from '../stores/stores.module';
import { ConnectorsController } from './connectors.controller';
import { ProductImportService } from './product-import.service';

@Module({
  imports: [CatalogModule, StoresModule],
  controllers: [ConnectorsController],
  providers: [ProductImportService],
})
export class ConnectorsModule {}
