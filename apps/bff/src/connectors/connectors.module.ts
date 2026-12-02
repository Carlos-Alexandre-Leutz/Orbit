import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { ConnectorsController } from './connectors.controller';

@Module({
  imports: [HttpModule],
  controllers: [ConnectorsController],
})
export class ConnectorsModule {}
