import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ConnectorsController } from './connectors.controller';
import {
  CsvConnector,
  CsvError,
  detectDelimiter,
  MAX_CSV_BYTES,
  normalizeColumn,
  parseCsv,
} from './csv-connector';
import {
  parsePriceToCents,
  ProductImportService,
} from './product-import.service';

describe('parseCsv', () => {
  it('reads quoted cells, doubled quotes and line breaks inside quotes', () => {
    const rows = parseCsv('a,b\n"x, y","say ""hi"""\n"two\nlines",z\n', ',');
    expect(rows).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"'],
      ['two\nlines', 'z'],
    ]);
  });

  it('handles Windows line endings and drops empty lines', () => {
    expect(parseCsv('a,b\r\n1,2\r\n\r\n', ',')).toEqual([
      ['a', 'b'],
      ['1', '2'],
    ]);
  });

  it('refuses a quote that is never closed', () => {
    expect(() => parseCsv('a,b\n"open,1', ',')).toThrow(CsvError);
  });
});

describe('the delimiter and the header', () => {
  it('finds the delimiter a spreadsheet used', () => {
    expect(detectDelimiter('a,b,c')).toBe(',');
    expect(detectDelimiter('a;b;c')).toBe(';');
    expect(detectDelimiter('a\tb\tc')).toBe('\t');
    expect(detectDelimiter('single')).toBe(',');
  });

  it('makes a header plain', () => {
    expect(normalizeColumn(' Preço (R$) ')).toBe('preco_r');
    expect(normalizeColumn('Nome do Produto')).toBe('nome_do_produto');
  });
});

describe('CsvConnector', () => {
  it('describes the columns and gives the rows with their line', () => {
    const read = new CsvConnector(
      '﻿SKU;Nome;Preço\nMUG-1;Caneca;45,50\nMUG-2;Copo;12\n',
    ).read();
    expect(read.schema).toEqual({ columns: ['sku', 'nome', 'preco'], rows: 2 });
    expect(read.rows[1]).toEqual({
      line: 3,
      values: { sku: 'MUG-2', nome: 'Copo', preco: '12' },
    });
    expect(read.issues).toEqual([]);
  });

  it('reports a row with the wrong number of cells and keeps reading the rest', () => {
    const read = new CsvConnector('a,b\n1,2\n3\n4,5\n').read();
    expect(read.rows.map((r) => r.line)).toEqual([2, 4]);
    expect(read.issues).toEqual([
      { line: 3, message: 'Expected 2 cells and found 1' },
    ]);
  });

  it.each([
    ['', 'header line'],
    ['a,b\n', 'header line'],
    ['a,a\n1,2', 'same name'],
    ['a,\n1,2', 'needs a name'],
    ['PK\u0003\u0004xl/workbook', 'xlsx'],
    [`a\n${'x'.repeat(MAX_CSV_BYTES)}`, 'KB'],
    [`a\n${'1\n'.repeat(501)}`, '500 rows'],
  ])('refuses a bad file: %#', (text, message) => {
    expect(() => new CsvConnector(text).read()).toThrow(message);
  });
});

describe('prices', () => {
  it.each([
    ['45', 4500],
    ['45.5', 4550],
    ['45,50', 4550],
    ['R$ 1.234,56', 123456],
    ['$1,234.56', 123456],
    ['1.234', 123400],
    ['0', 0],
  ])('reads %j as %d cents', (text, cents) => {
    expect(parsePriceToCents(text)).toBe(cents);
  });

  it('gives null for text that is no price', () => {
    expect(parsePriceToCents('free')).toBeNull();
    expect(parsePriceToCents('')).toBeNull();
  });
});

function service() {
  const created: Record<string, unknown>[] = [];
  const products = {
    create: jest.fn((storeId: string, dto: Record<string, unknown>) => {
      if (dto.sku === 'DUP-1')
        return Promise.reject(new Error('This SKU already exists'));
      created.push({ storeId, ...dto });
      return Promise.resolve({});
    }),
  };
  const stores = { ofSeller: jest.fn().mockResolvedValue({ id: 'store-1' }) };
  const prisma = { category: { upsert: jest.fn().mockResolvedValue({}) } };
  return {
    created,
    products,
    stores,
    prisma,
    service: new ProductImportService(
      products as never,
      stores as never,
      prisma as never,
    ),
  };
}

const FILE = `sku;nome;descricao;preco;estoque;categoria
mug-1;Caneca;Cerâmica;45,50;12;Cozinha
cup-2;Copo;;12;3;Cozinha
bad-3;Sem preço;;abc;1;Mesa
;Sem sku;;10;1;Mesa
dup-1;Repetido;;10;1;Mesa
x;Curto;;10;1;Mesa
`;

describe('ProductImportService', () => {
  it('maps the columns by their usual names, in Portuguese or English', () => {
    const { service: s } = service();
    const preview = s.previewCsv(FILE);
    expect(preview.mapped).toMatchObject({
      sku: 'sku',
      name: 'nome',
      price: 'preco',
      stock: 'estoque',
      category: 'categoria',
      description: 'descricao',
    });
    expect(
      s.previewCsv('SKU,Name,Price,Stock,Category\nA-1,Mug,4.50,2,Home\n')
        .valid,
    ).toBe(1);
  });

  it('checks every row with the rules of the product form and says what is wrong, by line', () => {
    const { service: s } = service();
    const preview = s.previewCsv(FILE);
    expect(preview.valid).toBe(3); // mug-1, cup-2, dup-1 (the duplicate is found only when it is created)
    const bad = preview.rows.filter((r) => !r.ok);
    expect(bad.map((r) => r.line)).toEqual([4, 5, 7]);
    expect(bad[0].errors).toContain('The price is not a number');
    expect(bad[1].errors.join(' ')).toMatch(/sku/i);
    expect(bad[2].errors.join(' ')).toMatch(/sku/i);
    const good = preview.rows[0];
    expect(good.product).toMatchObject({
      sku: 'MUG-1',
      name: 'Caneca',
      priceCents: 4550,
      stock: 12,
      categoryName: 'Cozinha',
    });
  });

  it('writes nothing when it only previews', () => {
    const { service: s, products } = service();
    s.previewCsv(FILE);
    expect(products.create).not.toHaveBeenCalled();
  });

  it('imports the valid rows into the store of the seller, creating the category, and reports the others', async () => {
    const { service: s, created, stores, prisma } = service();
    const result = await s.importCsv('seller-1', FILE);
    expect(stores.ofSeller).toHaveBeenCalledWith('seller-1');
    expect(created.map((c) => [c.storeId, c.sku, c.categorySlug])).toEqual([
      ['store-1', 'MUG-1', 'cozinha'],
      ['store-1', 'CUP-2', 'cozinha'],
    ]);
    expect(prisma.category.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { storeId_slug: { storeId: 'store-1', slug: 'cozinha' } },
      }),
    );
    expect(result.created).toBe(2);
    expect(result.failed.map((f) => f.line)).toEqual([4, 5, 6, 7]);
    expect(result.failed.find((f) => f.line === 6)!.message).toBe(
      'This SKU already exists',
    );
  });

  it('never reads a store from the file: a column called store is ignored', async () => {
    const { service: s, created } = service();
    await s.importCsv(
      'seller-1',
      'sku,name,price,stock,category,store,storeid\nA-1,Mug,4,1,Home,other,other\n',
    );
    expect(created[0].storeId).toBe('store-1');
    expect(created[0]).not.toHaveProperty('store');
  });
});

describe('ConnectorsController', () => {
  const request = { user: { id: 'seller-1', role: Role.SELLER } } as never;

  it('turns a bad file into a 400 with a sentence', async () => {
    const imports = {
      previewCsv: jest.fn(() => {
        throw new CsvError(
          'This looks like an .xlsx file: export it as CSV first',
        );
      }),
      importCsv: jest.fn().mockRejectedValue(new CsvError('x')),
    };
    const controller = new ConnectorsController(
      imports as never,
      { record: jest.fn() } as never,
    );
    expect(() => controller.preview({ csv: 'PK' })).toThrow(
      BadRequestException,
    );
    await expect(
      controller.import(request, { csv: 'PK' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('audits an import with how much came in, not what the file said', async () => {
    const imports = {
      importCsv: jest.fn().mockResolvedValue({
        created: 2,
        failed: [{ line: 4, message: 'secret-looking text' }],
        skus: ['A'],
      }),
    };
    const audit = { record: jest.fn().mockResolvedValue({}) };
    const controller = new ConnectorsController(
      imports as never,
      audit as never,
    );
    await controller.import(request, { csv: 'sku,name\nA,B' });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        actorId: 'seller-1',
        tool: 'connectors.csv_import_products',
        parameters: { bytes: 12 },
        result: { created: 2, failed: 1 },
      }),
    );
  });
});
