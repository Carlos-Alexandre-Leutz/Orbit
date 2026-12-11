import { Module } from '@nestjs/common';
import { HttpModule } from '@nestjs/axios';
import { SellerController } from './seller.controller';

@Module({
  imports: [HttpModule],
  controllers: [SellerController],
})
export class SellerModule {}
