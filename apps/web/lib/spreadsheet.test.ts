import { describe, expect, it } from 'vitest';
import { isXlsx, rowsToCsv } from './spreadsheet';

describe('rowsToCsv', () => {
  it('joins cells with commas and rows with line breaks', () => {
    expect(
      rowsToCsv([
        ['sku', 'name', 'price'],
        ['A-1', 'Skillet', 34.9],
      ]),
    ).toBe('sku,name,price\nA-1,Skillet,34.9');
  });

  it('quotes a cell with a comma, a quote or a line break', () => {
    expect(rowsToCsv([['a, b', 'say "hi"', 'one\ntwo']])).toBe(
      '"a, b","say ""hi""","one\ntwo"',
    );
  });

  it('writes an empty cell for a blank one and a plain date for a date', () => {
    expect(
      rowsToCsv([[null, undefined, new Date('2026-12-08T12:00:00Z'), true]]),
    ).toBe(',,2026-12-08,true');
  });
});

describe('isXlsx', () => {
  it('knows a spreadsheet by its extension or its type', () => {
    expect(isXlsx({ name: 'Produtos.XLSX', type: '' })).toBe(true);
    expect(
      isXlsx({
        name: 'x',
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }),
    ).toBe(true);
    expect(isXlsx({ name: 'produtos.csv', type: 'text/csv' })).toBe(false);
  });
});
