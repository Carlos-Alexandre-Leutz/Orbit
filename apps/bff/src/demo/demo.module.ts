import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { DemoController } from './demo.controller';

@Module({
  imports: [HttpModule],
  controllers: [DemoController],
})
export class DemoModule {}
