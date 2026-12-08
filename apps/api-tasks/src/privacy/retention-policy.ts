/**
 * How long each kind of data is kept, and what happens when its time is up. One table, so the rule for a
 * data type is in one place and the expiration job (`RetentionService`) reads the same numbers a person
 * reads in `docs/privacidade-e-retencao.md`. The days can be changed with an environment variable.
 */
export interface RetentionRule {
  /** What is kept. */
  data: string;
  /** What the job does when the time is up. */
  action: 'delete' | 'clear' | 'keep';
  /** Days to keep it; `null` for data the job never removes. */
  days: number | null;
  /** The environment variable that overrides `days`. */
  env?: string;
  why: string;
}

function days(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback;
}

export function retentionRules(
  env: NodeJS.ProcessEnv = process.env,
): Record<string, RetentionRule> {
  return {
    anonymousAccounts: {
      data: 'Visitor accounts with no order',
      action: 'delete',
      days: null,
      why: 'They expire on their own date (`expiresAt`, 24 hours); an account with an order is a record of a sale and stays.',
    },
    passwordResetTokens: {
      data: 'Expired password reset tokens',
      action: 'clear',
      days: 0,
      why: 'An expired token is of no use and only the hash is kept anyway.',
    },
    toolRuns: {
      data: 'Records of tool executions (idempotency)',
      action: 'delete',
      days: days(env.RETENTION_TOOL_RUN_DAYS, 90),
      env: 'RETENTION_TOOL_RUN_DAYS',
      why: 'A repeat only matters for a short while; the audit log keeps the decision.',
    },
    approvals: {
      data: 'Decided or expired approvals, with the input of the call',
      action: 'delete',
      days: days(env.RETENTION_APPROVAL_DAYS, 180),
      env: 'RETENTION_APPROVAL_DAYS',
      why: 'The input of a call can hold an address; the audit log keeps who decided what.',
    },
    llmCalls: {
      data: 'Records of calls to a model (tokens, cost, latency)',
      action: 'delete',
      days: days(env.RETENTION_LLM_CALL_DAYS, 90),
      env: 'RETENTION_LLM_CALL_DAYS',
      why: 'Cost and latency are read in recent windows; no prompt is stored.',
    },
    productViews: {
      data: 'Product pages a signed-in shopper opened (they feed the picks for that shopper)',
      action: 'delete',
      days: days(env.RETENTION_PRODUCT_VIEW_DAYS, 90),
      env: 'RETENTION_PRODUCT_VIEW_DAYS',
      why: 'Only recent views say what a person likes now; they are also deleted when the person turns personalization off or deletes the account.',
    },
    conversations: {
      data: 'Conversations with the agent',
      action: 'delete',
      days: days(env.CONVERSATION_TTL_DAYS, 30),
      env: 'CONVERSATION_TTL_DAYS',
      why: 'MongoDB removes them with a TTL index; a user can also delete them at any time.',
    },
    auditLog: {
      data: 'Audit entries',
      action: 'keep',
      days: null,
      why: 'The log accepts inserts only (ADR-010); personal data is redacted before it is written.',
    },
    orders: {
      data: 'Orders, addresses used and invoices',
      action: 'keep',
      days: null,
      why: 'A sale is a fiscal and legal record; an account that bought is anonymised, not erased, when it is deleted.',
    },
  };
}

export const DAY_MS = 24 * 3_600_000;
