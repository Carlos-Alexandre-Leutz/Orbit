/** The biggest spreadsheet file the browser reads; the server limits the CSV it makes from it again. */
export const MAX_SHEET_BYTES = 2_000_000;

function cellText(cell: unknown): string {
  if (cell === null || cell === undefined) return '';
  if (cell instanceof Date) return cell.toISOString().slice(0, 10);
  return String(cell);
}

/** RFC 4180: a cell with a comma, a quote or a line break is quoted, and a quote inside it is doubled. */
function quote(text: string): string {
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

/**
 * Turns the rows of a spreadsheet's first sheet into CSV text, so an .xlsx goes through the same checks on the
 * server as an exported CSV. The seller's browser reads the file: the server never opens a spreadsheet.
 */
export function rowsToCsv(rows: readonly (readonly unknown[])[]): string {
  return rows
    .map((row) => row.map((cell) => quote(cellText(cell))).join(','))
    .join('\n');
}

export function isXlsx(file: { name: string; type: string }): boolean {
  return (
    file.name.toLowerCase().endsWith('.xlsx') ||
    file.type ===
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}
