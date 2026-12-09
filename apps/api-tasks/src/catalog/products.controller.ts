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
import { JwtService } from '@nestjs/jwt';
import type { Request } from 'express';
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
    private readonly jwt: JwtService,
  ) {}

  /** Public. A signed-in shopper is recognised only to pick products for them; a bad token is just "nobody". */
  @Get()
  async list(@Req() request: Request, @Query() query: ListProductsDto) {
    const userId = await this.shopperId(request);
    return this.products.list(query, {
      publicOnly: true,
      ...(userId ? { userId } : {}),
    });
  }

  private async shopperId(request: Request) {
    const [scheme, token] = (request.headers.authorization ?? '').split(' ');
    if (scheme !== 'Bearer' || !token) return undefined;
    try {
      const payload = await this.jwt.verifyAsync<{ sub?: string }>(token);
      return payload.sub;
    } catch {
      return undefined;
    }
  }

  // The seller's own products, drafts included: the public list shows nothing of a store that is not open.
  // It sits before `:id`, so "mine" is not read as a product id.
  @Get('mine')
  @Auth('SELLER')
  async mine(
    @Req() request: AuthenticatedRequest,
    @Query() query: ListProductsDto,
  ) {
    const store = await this.stores.ofSeller(request.user.id);
    return this.products.list({ ...query, store: store.slug });
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.products.get(id, { publicOnly: true });
  }

  // A signed-in shopper opened the page of a product; it only feeds the picks for that shopper.
  @Post(':id/view')
  @HttpCode(204)
  @Auth('CUSTOMER', 'SELLER')
  async view(
    @Req() request: AuthenticatedRequest,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.products.recordView(request.user.id, id);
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
