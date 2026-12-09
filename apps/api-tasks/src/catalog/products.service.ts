import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ImageStorage } from '../images/image-storage';
import { PrismaService } from '../prisma/prisma.service';
import { CreateProductDto } from './dto/create-product.dto';
import { ListProductsDto, ProductSort } from './dto/list-products.dto';
import { SetFeaturedDto } from './dto/set-featured.dto';
import { UpdateProductDto } from './dto/update-product.dto';

const WITH_CATEGORY = {
  category: { select: { slug: true, name: true } },
  store: { select: { slug: true, name: true } },
};
const DEFAULT_PAGE_SIZE = 20;
/** The best sellers are counted over this many days of paid orders. */
const BEST_SELLER_DAYS = 30;

/** `%` and `_` are wildcards in a LIKE pattern; a customer typing "100%" means the text "100%". */
const escapeLike = (word: string) => word.replace(/[\\%_]/g, '\\$&');

const ORDER: Record<ProductSort, Prisma.ProductOrderByWithRelationInput[]> = {
  name: [{ name: 'asc' }, { id: 'asc' }],
  price_asc: [{ priceCents: 'asc' }, { name: 'asc' }, { id: 'asc' }],
  price_desc: [{ priceCents: 'desc' }, { name: 'asc' }, { id: 'asc' }],
  newest: [{ createdAt: 'desc' }, { id: 'asc' }],
};

/** A store the public can see: published and not suspended. */
const OPEN_STORE = { published: true, suspendedAt: null } as const;

export interface ListScope {
  publicOnly?: boolean;
}

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly images: ImageStorage,
  ) {}

  /**
   * `publicOnly` is for what anyone can reach: a store that is still a draft or was suspended shows no
   * products. A seller's own list and the agents' tools leave it off.
   */
  async list(query: ListProductsDto, scope: ListScope = {}) {
    const page = query.page ?? 1;
    const pageSize = query.pageSize ?? DEFAULT_PAGE_SIZE;
    const where = this.filters(query, scope);
    const lead = await this.leadProducts(query, scope);
    if (lead.length > 0) {
      return this.listWithLead(query, where, lead, page, pageSize);
    }
    const [items, total] = await Promise.all([
      this.prisma.product.findMany({
        where,
        include: WITH_CATEGORY,
        orderBy: ORDER[query.sort ?? 'name'],
        skip: (page - 1) * pageSize,
        take: pageSize,
      }),
      this.prisma.product.count({ where }),
    ]);
    return { items, total, page, pageSize };
  }

  /**
   * The products that come first on the store home: the ones the seller picked, in their order, or the best
   * sellers of the last days when the seller picked none. Empty when the customer searched, filtered or chose
   * a sort, when the store turned this off, or when there is nothing to show.
   */
  private async leadProducts(query: ListProductsDto, scope: ListScope) {
    const plain =
      !query.q?.trim() &&
      !query.category &&
      query.inStock === undefined &&
      (query.sort === undefined || query.sort === 'name');
    if (!query.featuredFirst || !query.store || !plain) return [];
    const store = await this.prisma.store.findUnique({
      where: { slug: query.store },
      select: {
        id: true,
        published: true,
        suspendedAt: true,
        featuredEnabled: true,
        featuredCount: true,
      },
    });
    if (!store || !store.featuredEnabled || store.featuredCount <= 0) return [];
    if (scope.publicOnly && (!store.published || store.suspendedAt)) return [];
    const picked = await this.prisma.product.findMany({
      where: {
        storeId: store.id,
        active: true,
        stock: { gt: 0 },
        featuredPosition: { not: null },
      },
      include: WITH_CATEGORY,
      orderBy: { featuredPosition: 'asc' },
      take: store.featuredCount,
    });
    if (picked.length > 0) return picked;
    return this.bestSellers(store.id, store.featuredCount);
  }

  /** The products of a store that sold the most units in paid orders lately, still on sale and in stock. */
  private async bestSellers(storeId: string, count: number) {
    const since = new Date(Date.now() - BEST_SELLER_DAYS * 24 * 60 * 60 * 1000);
    const rows = await this.prisma.orderItem.groupBy({
      by: ['productId'],
      where: {
        order: {
          storeId,
          status: { in: ['PAID', 'SHIPPED', 'DELIVERED'] },
          createdAt: { gte: since },
        },
      },
      _sum: { quantity: true },
      orderBy: { _sum: { quantity: 'desc' } },
      take: count * 3,
    });
    if (rows.length === 0) return [];
    const products = await this.prisma.product.findMany({
      where: {
        id: { in: rows.map((row) => row.productId) },
        storeId,
        active: true,
        stock: { gt: 0 },
      },
      include: WITH_CATEGORY,
    });
    const byId = new Map(products.map((product) => [product.id, product]));
    return rows
      .map((row) => byId.get(row.productId))
      .filter((product): product is (typeof products)[number] => !!product)
      .slice(0, count);
  }

  /** One page of the list with `lead` first and everything else after it, never repeating a product. */
  private async listWithLead(
    query: ListProductsDto,
    where: Prisma.ProductWhereInput,
    lead: Awaited<ReturnType<ProductsService['leadProducts']>>,
    page: number,
    pageSize: number,
  ) {
    const skip = (page - 1) * pageSize;
    const head = lead.slice(skip, skip + pageSize);
    const restTake = pageSize - head.length;
    const restWhere = { ...where, id: { notIn: lead.map((p) => p.id) } };
    const [rest, total] = await Promise.all([
      restTake > 0
        ? this.prisma.product.findMany({
            where: restWhere,
            include: WITH_CATEGORY,
            orderBy: ORDER[query.sort ?? 'name'],
            skip: Math.max(0, skip - lead.length),
            take: restTake,
          })
        : Promise.resolve([]),
      this.prisma.product.count({ where }),
    ]);
    return { items: [...head, ...rest], total, page, pageSize };
  }

  /**
   * Every word of `q` must appear in the name, description or SKU (case does not matter),
   * so "cast skillet" finds "Cast iron skillet". Words are matched as plain text.
   */
  private filters(
    query: ListProductsDto,
    scope: ListScope = {},
  ): Prisma.ProductWhereInput {
    const words = (query.q ?? '')
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 8)
      .map(escapeLike);
    return {
      active: true,
      ...(query.store || scope.publicOnly
        ? {
            store: {
              ...(query.store ? { slug: query.store } : {}),
              ...(scope.publicOnly ? OPEN_STORE : {}),
            },
          }
        : {}),
      ...(query.category ? { category: { slug: query.category } } : {}),
      ...(query.inStock === true ? { stock: { gt: 0 } } : {}),
      ...(query.inStock === false ? { stock: 0 } : {}),
      ...(words.length > 0
        ? {
            AND: words.map((word) => ({
              OR: [
                { name: { contains: word, mode: 'insensitive' as const } },
                {
                  description: { contains: word, mode: 'insensitive' as const },
                },
                { sku: { contains: word, mode: 'insensitive' as const } },
              ],
            })),
          }
        : {}),
    };
  }

  async get(id: string, scope: ListScope = {}) {
    const product = await this.prisma.product.findFirst({
      where: {
        id,
        active: true,
        ...(scope.publicOnly ? { store: OPEN_STORE } : {}),
      },
      include: WITH_CATEGORY,
    });
    if (!product) {
      throw new NotFoundException('Produto não encontrado');
    }
    return product;
  }

  /** Writes always carry the seller's own store id (from the session), never one sent by the client. */
  async create(storeId: string, dto: CreateProductDto) {
    const { categorySlug, ...data } = dto;
    const categoryId = await this.categoryId(storeId, categorySlug);
    await this.ownImagesOrFail(storeId, dto.imageIds);
    try {
      return await this.prisma.product.create({
        data: { ...data, categoryId, storeId },
        include: WITH_CATEGORY,
      });
    } catch (error) {
      throw this.translate(error);
    }
  }

  async update(storeId: string, id: string, dto: UpdateProductDto) {
    const { categorySlug, ...data } = dto;
    const categoryId = categorySlug
      ? await this.categoryId(storeId, categorySlug)
      : undefined;
    const before = await this.imageIdsOf(storeId, id);
    await this.ownImagesOrFail(storeId, dto.imageIds);
    try {
      const updated = await this.prisma.product.update({
        where: { id },
        data: { ...data, ...(categoryId ? { categoryId } : {}) },
        include: WITH_CATEGORY,
      });
      // Pictures taken off the product are deleted unless the store still shows them somewhere else.
      if (dto.imageIds) {
        const kept = new Set(dto.imageIds);
        await this.images.removeUnused(
          storeId,
          before.filter((imageId) => !kept.has(imageId)),
        );
      }
      return updated;
    } catch (error) {
      throw this.translate(error);
    }
  }

  /**
   * Replaces the seller's featured products: the first id gets position 1, and the products that were featured
   * before and are not in the list stop being. Only active products of this store can be featured.
   */
  async setFeatured(storeId: string, dto: SetFeaturedDto) {
    const ids = [...new Set(dto.productIds)];
    if (ids.length > 0) {
      const own = await this.prisma.product.count({
        where: { storeId, active: true, id: { in: ids } },
      });
      if (own !== ids.length) {
        throw new BadRequestException(
          'A featured product must be an active product of this store',
        );
      }
    }
    await this.prisma.$transaction([
      this.prisma.product.updateMany({
        where: { storeId, featuredPosition: { not: null } },
        data: { featuredPosition: null },
      }),
      ...ids.map((id, index) =>
        this.prisma.product.update({
          where: { id },
          data: { featuredPosition: index + 1 },
        }),
      ),
    ]);
    return { productIds: ids };
  }

  /** A product may only show pictures its own store uploaded. */
  private async ownImagesOrFail(storeId: string, ids?: string[]) {
    if (!ids || ids.length === 0) return;
    const owned = await this.prisma.image.count({
      where: { storeId, id: { in: ids } },
    });
    if (owned !== new Set(ids).size) {
      throw new BadRequestException('A picture does not belong to this store');
    }
  }

  /**
   * Hides the product; the row stays so orders that point at it keep working. Its pictures are deleted, because
   * a hidden product is never shown again and its pictures would only fill the database.
   */
  async remove(storeId: string, id: string) {
    const pictures = await this.imageIdsOf(storeId, id);
    try {
      await this.prisma.product.update({
        where: { id },
        data: { active: false, imageIds: [] },
      });
    } catch (error) {
      throw this.translate(error);
    }
    await this.images.removeUnused(storeId, pictures);
  }

  /** A product of another store is answered exactly like one that does not exist. */
  /** The pictures a product of this store has now; a product of another store is "not found". */
  private async imageIdsOf(storeId: string, id: string) {
    const own = await this.prisma.product.findFirst({
      where: { id, storeId },
      select: { imageIds: true },
    });
    if (!own) {
      throw new NotFoundException('Produto não encontrado');
    }
    return own.imageIds ?? [];
  }

  private async ownOrNotFound(storeId: string, id: string) {
    const own = await this.prisma.product.findFirst({
      where: { id, storeId },
      select: { id: true },
    });
    if (!own) {
      throw new NotFoundException('Produto não encontrado');
    }
  }

  /** A product uses a category of its own store (an old shared one still works, but the store's own wins). */
  private async categoryId(storeId: string, slug: string) {
    const category = await this.prisma.category.findFirst({
      where: { slug, OR: [{ storeId }, { storeId: null }] },
      orderBy: { storeId: { sort: 'asc', nulls: 'last' } },
    });
    if (!category) {
      throw new BadRequestException(`Unknown category: ${slug}`);
    }
    return category.id;
  }

  private translate(error: unknown) {
    if (error instanceof Prisma.PrismaClientKnownRequestError) {
      if (error.code === 'P2002') {
        return new ConflictException('Já existe um produto com este SKU');
      }
      if (error.code === 'P2025') {
        return new NotFoundException('Produto não encontrado');
      }
    }
    return error;
  }
}
