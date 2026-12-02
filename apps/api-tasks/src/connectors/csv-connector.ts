import {
  ConnectorIssue,
  ConnectorRead,
  ConnectorRow,
  DataSourceConnector,
} from './data-source-connector';

export const MAX_CSV_BYTES = 200_000;
export const MAX_CSV_ROWS = 500;

export class CsvError extends Error {}

/** The delimiter a spreadsheet exported: Excel in Brazil writes `;`, most others write `,` (or a tab). */
export function detectDelimiter(firstLine: string): string {
  const counts = [',', ';', '\t'].map((d) => ({
    d,
    n: firstLine.split(d).length - 1,
  }));
  return counts.sort((a, b) => b.n - a.n)[0].n > 0
    ? counts.sort((a, b) => b.n - a.n)[0].d
    : ',';
}

/** RFC 4180: quoted cells, `""` for a quote inside one, and line breaks inside quotes. */
export function parseCsv(text: string, delimiter: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"' && cell === '') quoted = true;
    else if (c === delimiter) {
      row.push(cell);
      cell = '';
    } else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (quoted) throw new CsvError('A quoted cell is never closed');
  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

/** The header as the code will look it up: lower case, no accents, words joined by `_`. */
export function normalizeColumn(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

/**
 * Reads a spreadsheet exported as CSV. It reads text, never runs anything in it, and is strict about size: a
 * file over 200 KB or 500 rows is refused instead of read in part. A spreadsheet in the `.xlsx` format is a
 * different file (a zip of XML) and is not read: export it as CSV first.
 */
export class CsvConnector implements DataSourceConnector {
  readonly id = 'csv';

  constructor(private readonly text: string) {}

  read(): ConnectorRead {
    if (Buffer.byteLength(this.text) > MAX_CSV_BYTES) {
      throw new CsvError(`The file is over ${MAX_CSV_BYTES / 1000} KB`);
    }
    const clean = this.text.replace(/^\uFEFF/, '');
    if (clean.startsWith('PK')) {
      throw new CsvError(
        'This looks like an .xlsx file: export it as CSV first',
      );
    }
    const firstLine = clean.split(/\r?\n/, 1)[0] ?? '';
    const table = parseCsv(clean, detectDelimiter(firstLine));
    if (table.length < 2) {
      throw new CsvError('The file needs a header line and at least one row');
    }
    if (table.length - 1 > MAX_CSV_ROWS) {
      throw new CsvError(`The file has more than ${MAX_CSV_ROWS} rows`);
    }
    const columns = table[0].map(normalizeColumn);
    if (columns.some((c) => c === '')) {
      throw new CsvError('Every column needs a name in the header line');
    }
    if (new Set(columns).size !== columns.length) {
      throw new CsvError('Two columns have the same name');
    }
    const rows: ConnectorRow[] = [];
    const issues: ConnectorIssue[] = [];
    table.slice(1).forEach((cells, index) => {
      const line = index + 2;
      if (cells.length !== columns.length) {
        issues.push({
          line,
          message: `Expected ${columns.length} cells and found ${cells.length}`,
        });
        return;
      }
      rows.push({
        line,
        values: Object.fromEntries(columns.map((c, i) => [c, cells[i].trim()])),
      });
    });
    return { schema: { columns, rows: rows.length }, rows, issues };
  }
}
