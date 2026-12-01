/** One audit entry as the evidence shows it. */
export interface AuditRow {
  id: string;
  occurredAt: Date;
  actorId: string | null;
  actorRole: string | null;
  tool: string;
  outcome: string;
  approverId: string | null;
  agent: string | null;
  model: string | null;
  promptVersion: string | null;
  correlationId: string | null;
  parameters: unknown;
  result: unknown;
}

const COLUMNS: (keyof AuditRow)[] = [
  'id',
  'occurredAt',
  'actorId',
  'actorRole',
  'tool',
  'outcome',
  'approverId',
  'agent',
  'model',
  'promptVersion',
  'correlationId',
  'parameters',
  'result',
];

/**
 * A cell of a CSV a spreadsheet will open. A value that starts with `=`, `+`, `-` or `@` would be run as a
 * formula, so it gets a leading apostrophe; anything with a comma, quote or line break is quoted.
 */
export function csvCell(value: unknown): string {
  let text =
    value === null || value === undefined
      ? ''
      : value instanceof Date
        ? value.toISOString()
        : typeof value === 'object'
          ? JSON.stringify(value)
          : String(value as string | number | boolean | bigint);
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: AuditRow[]): string {
  const lines = [COLUMNS.join(',')];
  for (const row of rows) {
    lines.push(COLUMNS.map((column) => csvCell(row[column])).join(','));
  }
  return `${lines.join('\r\n')}\r\n`;
}
