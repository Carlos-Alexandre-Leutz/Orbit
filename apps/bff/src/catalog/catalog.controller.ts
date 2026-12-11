import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiQuery,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { callStoreApi } from '../upstream';
import {
  CategoryDto,
  CreateCategoryBody,
  CreateProductBody,
  ProductDto,
  ProductPageDto,
  UpdateProductBody,
} from './dto';

/** The catalog for the browser. Reading is public; writing needs a seller or admin session, checked by the store API. */
@ApiTags('catalog')
@Controller()
export class CatalogController {
  constructor(private readonly http: HttpService) {}

  @Get('products')
  @ApiOperation({ summary: 'List and search active products, paged' })
  @ApiQuery({
    name: 'q',
    required: false,
    description:
      'Words to find in name, description or SKU; every word must match',
  })
  @ApiQuery({ name: 'category', required: false, description: 'Category slug' })
  @ApiQuery({ name: 'inStock', required: false, type: Boolean })
  @ApiQuery({
    name: 'sort',
    required: false,
    enum: ['name', 'price_asc', 'price_desc', 'newest'],
  })
  @ApiQuery({ name: 'page', required: false })
  @ApiQuery({ name: 'pageSize', required: false, description: 'At most 100' })
  @ApiResponse({ status: 200, type: ProductPageDto })
  list(
    @Query() query: Record<string, unknown>,
    @Headers('authorization') authorization?: string,
  ) {
    // The session, when there is one, only lets the store API pick products for that shopper.
    return callStoreApi(this.http, 'get', '/products', {
      query,
      authorization,
      fallback: 'Erro ao listar produtos',
    });
  }

  @Get('products/mine')
  @ApiBearerAuth()
  @ApiOperation({
    summary: "List the seller's own products, drafts included (seller)",
  })
  @ApiResponse({ status: 200, type: ProductPageDto })
  @ApiResponse({ status: 401, description: 'No session' })
  @ApiResponse({ status: 403, description: 'Not a seller' })
  mine(
    @Query() query: Record<string, unknown>,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'get', '/products/mine', {
      query,
      authorization,
      fallback: 'Erro ao listar produtos',
    });
  }

  @Get('products/:id')
  @ApiOperation({ summary: 'Read one active product' })
  @ApiResponse({ status: 200, type: ProductDto })
  @ApiResponse({ status: 404, description: 'Unknown or removed product' })
  get(@Param('id') id: string) {
    return callStoreApi(
      this.http,
      'get',
      `/products/${encodeURIComponent(id)}`,
      {
        fallback: 'Erro ao carregar o produto',
      },
    );
  }

  @Post('products/:id/view')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Note that I opened a product page (feeds my picks in that store)',
  })
  async view(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    await callStoreApi(
      this.http,
      'post',
      `/products/${encodeURIComponent(id)}/view`,
      { authorization, fallback: 'Could not note the view' },
    );
  }

  @Post('products')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a product (seller or admin)' })
  @ApiResponse({ status: 201, type: ProductDto })
  @ApiResponse({
    status: 400,
    description: 'Invalid input or unknown category',
  })
  @ApiResponse({ status: 401, description: 'No session' })
  @ApiResponse({ status: 403, description: 'Not a seller or admin' })
  @ApiResponse({ status: 409, description: 'SKU already used' })
  create(
    @Body() body: CreateProductBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'post', '/products', {
      body,
      authorization,
      fallback: 'Erro ao criar o produto',
    });
  }

  @Put('products/featured')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Set the featured products of my store, in order (seller)',
  })
  @ApiResponse({ status: 200 })
  setFeatured(
    @Body() body: { productIds: string[] },
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'put', '/products/featured', {
      body,
      authorization,
      fallback: 'Could not save the featured products',
    });
  }

  @Patch('products/:id')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Change a product; the SKU cannot change (seller or admin)',
  })
  @ApiResponse({ status: 200, type: ProductDto })
  update(
    @Param('id') id: string,
    @Body() body: UpdateProductBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'patch',
      `/products/${encodeURIComponent(id)}`,
      {
        body,
        authorization,
        fallback: 'Erro ao alterar o produto',
      },
    );
  }

  @Delete('products/:id')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Remove a product: it is hidden, not deleted (seller or admin)',
  })
  @ApiResponse({ status: 204 })
  remove(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'delete',
      `/products/${encodeURIComponent(id)}`,
      {
        authorization,
        fallback: 'Erro ao remover o produto',
      },
    );
  }

  @Get('categories')
  @ApiOperation({ summary: 'List categories' })
  @ApiResponse({ status: 200, type: [CategoryDto] })
  categories() {
    return callStoreApi(this.http, 'get', '/categories', {
      fallback: 'Erro ao listar categorias',
    });
  }

  @Get('categories/mine')
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'The categories of my store, with product counts (seller)',
  })
  myCategories(@Headers('authorization') authorization?: string) {
    return callStoreApi(this.http, 'get', '/categories/mine', {
      authorization,
      fallback: 'Could not load your categories',
    });
  }

  @Post('categories')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Create a category in my store (seller)' })
  @ApiResponse({ status: 201, type: CategoryDto })
  createCategory(
    @Body() body: CreateCategoryBody,
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(this.http, 'post', '/categories', {
      body,
      authorization,
      fallback: 'Could not create the category',
    });
  }

  @Patch('categories/:id')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Rename one of my categories (seller)' })
  renameCategory(
    @Param('id') id: string,
    @Body() body: { name: string },
    @Headers('authorization') authorization?: string,
  ) {
    return callStoreApi(
      this.http,
      'patch',
      `/categories/${encodeURIComponent(id)}`,
      { body, authorization, fallback: 'Could not rename the category' },
    );
  }

  @Delete('categories/:id')
  @HttpCode(204)
  @ApiBearerAuth()
  @ApiOperation({
    summary: 'Delete one of my categories when it has no products (seller)',
  })
  async deleteCategory(
    @Param('id') id: string,
    @Headers('authorization') authorization?: string,
  ) {
    await callStoreApi(
      this.http,
      'delete',
      `/categories/${encodeURIComponent(id)}`,
      { authorization, fallback: 'Could not delete the category' },
    );
  }
}
