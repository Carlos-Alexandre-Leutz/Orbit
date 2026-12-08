import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { AuthenticatedRequest } from '../auth/authenticated-user';
import { Auth } from '../auth/roles.decorator';
import { StoresService } from '../stores/stores.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsDto } from './dto/list-products.dto';
import { SetFeaturedDto } from './dto/set-featured.dto';
import { UpdateProductDto } from './dto/update-product.dto';
import { ProductsService } from './products.service';

@Controller('products')
export class ProductsController {
  constructor(
    private readonly products: ProductsService,
    private readonly stores: StoresService,
  ) {}

  @Get()
  list(@Query() query: ListProductsDto) {
    return this.products.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id);
  }

  // Only a seller writes products, and only in the store that seller owns.
  @Post()
  @Auth('SELLER')
  async create(
    @Req() request: AuthenticatedRequest,
    @Body() dto: CreateProductDto,
  ) {
    const store = await this.stores.ofSeller(request.user.id);
    return this.products.create(store.id, dto);
  }

  // Declared before the routes with an id, so "featured" is never taken for one.
  @Put('featured')
  @Auth('SELLER')
  async setFeatured(
    @Req() request: AuthenticatedRequest,
    @Body() dto: SetFeaturedDto,
  ) {
    const store = await this.stores.ofSeller(request.user.id);
    return this.products.setFeatured(store.id, dto);
  }

  @Patch(':id')
  @Auth('SELLER')
  async update(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateProductDto,
  ) {
    const store = await this.stores.ofSeller(request.user.id);
    return this.products.update(store.id, id, dto);
  }

  @Delete(':id')
  @HttpCode(204)
  @Auth('SELLER')
  async remove(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const store = await this.stores.ofSeller(request.user.id);
    return this.products.remove(store.id, id);
  }
}
