import { Injectable } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CreateProductDto } from '../catalog/dto/create-product.dto';
import { ProductsService } from '../catalog/products.service';
import { PrismaService } from '../prisma/prisma.service';
import { slugFromName } from '../stores/store-slug';
import { StoresService } from '../stores/stores.service';
import { CsvConnector, CsvError } from './csv-connector';
import { ConnectorRow, DataSourceConnector } from './data-source-connector';

/** The names a spreadsheet may use for each field, after the header is made plain (`Preço` is `preco`). */
const ALIASES: Record<string, string[]> = {
  sku: ['sku', 'codigo', 'code', 'ref', 'reference'],
  name: ['name', 'nome', 'title', 'produto', 'product'],
  description: ['description', 'descricao', 'desc'],
  price: ['price', 'preco', 'valor'],
  priceCents: ['pricecents', 'price_cents', 'preco_centavos'],
  stock: ['stock', 'estoque', 'quantity', 'quantidade', 'qty'],
  category: ['category', 'categoria'],
};

export interface ImportRow {
  line: number;
  ok: boolean;
  product?: CreateProductDto & { categoryName: string };
  errors: string[];
}

export interface ImportPreview {
  columns: string[];
  mapped: Record<string, string | null>;
  rows: ImportRow[];
  valid: number;
  invalid: number;
  /** Problems with the file itself, such as a row with the wrong number of cells. */
  fileIssues: { line: number; message: string }[];
}

const find = (columns: string[], field: string) =>
  columns.find((c) => ALIASES[field].includes(c)) ?? null;

/** `45`, `45.5`, `45,50` and `$ 1.234,56` are all prices; the answer is in whole cents, or null. */
export function parsePriceToCents(text: string): number | null {
  const cleaned = text.replace(/[^\d.,]/g, '');
  if (!cleaned) return null;
  const lastComma = cleaned.lastIndexOf(',');
  const lastDot = cleaned.lastIndexOf('.');
  const decimal = Math.max(lastComma, lastDot);
  // The last separator is the decimal one only when it has one or two digits after it.
  const tail = decimal >= 0 ? cleaned.length - decimal - 1 : 0;
  const normalized =
    decimal >= 0 && tail >= 1 && tail <= 2
      ? `${cleaned.slice(0, decimal).replace(/[.,]/g, '')}.${cleaned.slice(decimal + 1)}`
      : cleaned.replace(/[.,]/g, '');
  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/**
 * Brings the products of a spreadsheet into the store of the seller (PBI-36). The connector reads the file;
 * this service maps the columns, checks every row with the same rules as the product form (the DTO), and
 * imports only the rows that pass. The store is the one of the signed-in seller, never named in the file.
 * A row that fails is reported with its line and never stops the others.
 */
@Injectable()
export class ProductImportService {
  constructor(
    private readonly products: ProductsService,
    private readonly stores: StoresService,
    private readonly prisma: PrismaService,
  ) {}

  /** Reads and checks the file; nothing is written. */
  preview(connector: DataSourceConnector): ImportPreview {
    const { schema, rows, issues } = connector.read();
    const mapped = Object.fromEntries(
      Object.keys(ALIASES).map((f) => [f, find(schema.columns, f)]),
    );
    const checked = rows.map((row) => this.check(row, mapped));
    return {
      columns: schema.columns,
      mapped,
      rows: checked,
      valid: checked.filter((r) => r.ok).length,
      invalid: checked.filter((r) => !r.ok).length,
      fileIssues: issues,
    };
  }

  previewCsv(text: string): ImportPreview {
    return this.preview(new CsvConnector(text));
  }

  /** Imports the valid rows. A product whose SKU the store already has is reported, not overwritten. */
  async importCsv(userId: string, text: string) {
    const preview = this.previewCsv(text);
    const store = await this.stores.ofSeller(userId);
    const created: { line: number; sku: string }[] = [];
    const failed: { line: number; message: string }[] = [
      ...preview.rows
        .filter((r) => !r.ok)
        .map((r) => ({ line: r.line, message: r.errors.join('; ') })),
      ...preview.fileIssues,
    ];
    for (const row of preview.rows.filter((r) => r.ok && r.product)) {
      const { categoryName, ...dto } = row.product!;
      try {
        const slug = await this.categorySlug(store.id, categoryName);
        await this.products.create(store.id, { ...dto, categorySlug: slug });
        created.push({ line: row.line, sku: dto.sku });
      } catch (error) {
        failed.push({
          line: row.line,
          message:
            error instanceof Error ? error.message : 'Could not create it',
        });
      }
    }
    return {
      created: created.length,
      failed: failed.sort((a, b) => a.line - b.line),
      skus: created.map((c) => c.sku),
    };
  }

  /** The slug of the store's category with this name; it is created when the store has none. */
  private async categorySlug(storeId: string, name: string): Promise<string> {
    const slug = slugFromName(name);
    await this.prisma.category.upsert({
      where: { storeId_slug: { storeId, slug } },
      create: { storeId, slug, name },
      update: {},
    });
    return slug;
  }

  private check(
    row: ConnectorRow,
    mapped: Record<string, string | null>,
  ): ImportRow {
    const get = (field: string) =>
      mapped[field] ? (row.values[mapped[field]] ?? '') : '';
    const errors: string[] = [];
    let priceCents: number | null = null;
    if (mapped.priceCents) priceCents = Number(get('priceCents'));
    else if (mapped.price) priceCents = parsePriceToCents(get('price'));
    if (priceCents === null || !Number.isInteger(priceCents)) {
      errors.push('The price is not a number');
    }
    const stockText = get('stock') || '0';
    const stock = Number(stockText);
    if (!Number.isInteger(stock))
      errors.push('The stock is not a whole number');
    const categoryName = get('category');
    if (!categoryName || !slugFromName(categoryName)) {
      errors.push('The category is missing');
    }
    const dto = plainToInstance(CreateProductDto, {
      sku: get('sku').toUpperCase(),
      name: get('name'),
      ...(get('description') ? { description: get('description') } : {}),
      priceCents,
      stock,
      // The real category is made at import time; the check only needs a slug that has the right shape.
      categorySlug: slugFromName(categoryName) || 'x',
    });
    for (const e of validateSync(dto, { whitelist: true })) {
      errors.push(
        ...Object.values(e.constraints ?? { x: `${e.property} is not valid` }),
      );
    }
    if (errors.length > 0) return { line: row.line, ok: false, errors };
    return {
      line: row.line,
      ok: true,
      errors: [],
      product: { ...dto, categoryName },
    };
  }
}

export { CsvError };
