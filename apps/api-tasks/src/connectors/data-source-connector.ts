/**
 * One row read from a data source: its line (the one a person sees in the spreadsheet, where the header is
 * line 1) and column name to text. A connector never interprets a value.
 */
export interface ConnectorRow {
  line: number;
  values: Record<string, string>;
}

export interface ConnectorSchema {
  /** The columns, in the order the source has them. */
  columns: string[];
  rows: number;
}

/** What a connector found wrong in a source; the line is the one a person sees in the spreadsheet (header is 1). */
export interface ConnectorIssue {
  line: number;
  message: string;
}

export interface ConnectorRead {
  schema: ConnectorSchema;
  rows: ConnectorRow[];
  /** Problems with the source itself (a row with the wrong number of cells), not with what the data means. */
  issues: ConnectorIssue[];
}

/**
 * The port to where a store's data lives outside Orbit (PBI-36): a spreadsheet today, an ERP or a marketplace
 * later. A connector only reads and describes: turning rows into products or orders, and deciding what is
 * allowed, is the job of the service that uses it, so every new source gets the same checks.
 */
export interface DataSourceConnector {
  /** A short name for the log and the screens, such as `csv`. */
  readonly id: string;
  read(): ConnectorRead;
}
