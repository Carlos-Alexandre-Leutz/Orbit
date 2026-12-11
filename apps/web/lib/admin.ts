import { bffRequest } from './bff';
import { sessionToken } from './auth';

export interface AdminStore {
  slug: string;
  name: string;
  published: boolean;
  createdAt: string;
  owner: { id: string; email: string; name: string | null };
  plan: { id: string; name: string; priceCents: number; currency: string };
  paidUntil: string | null;
  subscriptionStatus: string | null;
  trialEndsAt: string | null;
  /** The plan is paid for today (a subscription on, or a recorded payment). */
  paid: boolean;
  suspended: boolean;
  suspendedAt: string | null;
  suspendedReason: string | null;
  paymentConnected: boolean;
  orders: number;
}

export interface AdminStoreDetail extends AdminStore {
  history: {
    id: string;
    action: 'RECORD_PAYMENT' | 'SUSPEND' | 'REACTIVATE';
    detail: Record<string, unknown>;
    createdAt: string;
  }[];
}

export interface AdminOverview {
  stores: number;
  paying: number;
  suspended: number;
  monthlyCents: number;
  currency: string;
}

/**
 * The secret address of the owner's area, from `ADMIN_PATH` in the environment (never in the code or the
 * repository). Without it the area does not exist: every page and call answers "not found".
 */
export function adminPath(): string | null {
  const path = process.env.ADMIN_PATH?.trim();
  return path && /^[a-z0-9][a-z0-9-]{3,31}$/.test(path) ? path : null;
}

async function admin<T>(path: string): Promise<T | null> {
  const base = adminPath();
  if (!base) return null;
  const result = await bffRequest<T>(`/${base}${path}`, {
    token: await sessionToken(),
  });
  if (!result.ok) {
    // The status and the part after the secret address only: the address itself never goes to a log.
    console.error(
      `[owner area] ${path} answered ${result.status}`,
      result.data,
    );
  }
  return result.ok ? result.data : null;
}

export interface AdminPlan {
  id: string;
  name: string;
  priceCents: number;
  currency: string;
}

export const getAdminPlans = () => admin<AdminPlan[]>('/plans');
export const getAdminOverview = () => admin<AdminOverview>('/overview');
export const getAdminStores = () => admin<AdminStore[]>('/stores');
export const getAdminStore = (slug: string) =>
  admin<AdminStoreDetail>(`/stores/${encodeURIComponent(slug)}`);

/** Money of the plans: in the currency the plan is charged in, not the store's. */
export function money(cents: number, currency: string): string {
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency }).format(
    cents / 100,
  );
}

export interface AuditEntryRow {
  id: string;
  occurredAt: string;
  actorId: string | null;
  actorRole: string | null;
  tool: string;
  outcome: string;
  approverId: string | null;
  agent: string | null;
  correlationId: string | null;
  parameters: unknown;
  result: unknown;
}

export interface AuditFilters {
  orderId?: string;
  userId?: string;
  tool?: string;
  from?: string;
  to?: string;
  after?: string;
}

/** The query string for the audit page and its export: only the filters that have a value. */
export function auditQuery(
  filters: AuditFilters,
  extra: Record<string, string> = {},
): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, ...extra })) {
    if (value) params.set(key, value);
  }
  const text = params.toString();
  return text ? `?${text}` : '';
}

export async function getAdminAudit(filters: AuditFilters) {
  return admin<{ items: AuditEntryRow[]; next: string | null }>(
    `/audit${auditQuery(filters)}`,
  );
}

export interface TraceSummary {
  correlationId: string;
  method: string;
  route: string;
  status: number;
  durationMs: number;
  startedAt: string;
  steps: number;
}

export interface ViewEntry {
  at: string;
  kind: 'request' | 'step' | 'tool' | 'model';
  title: string;
  outcome?: string;
  durationMs?: number;
  detail: Record<string, unknown>;
}

export interface ExecutionView {
  correlationId: string;
  request: {
    method: string;
    route: string;
    status: number;
    durationMs: number;
    startedAt: string;
    error?: string;
  } | null;
  entries: ViewEntry[];
  totals: {
    toolCalls: number;
    modelCalls: number;
    inputTokens: number;
    outputTokens: number;
    costMicroUsd: number;
    modelLatencyMs: number;
  };
}

export const getAdminTraces = () => admin<TraceSummary[]>('/traces');
export const getAdminTrace = (correlationId: string) =>
  admin<ExecutionView>(`/traces/${encodeURIComponent(correlationId)}`);

export interface LlmLogRow {
  id: string;
  createdAt: string;
  correlationId: string | null;
  purpose: string;
  model: string;
  outcome: 'SUCCESS' | 'FAILURE';
  cached: boolean;
  inputTokens: number;
  outputTokens: number;
  costMicroUsd: number;
  latencyMs: number;
  error: string | null;
}

export interface LlmLogs {
  items: LlmLogRow[];
  last24h: {
    calls: number;
    failuresByError: { model: string; error: string | null; count: number }[];
  };
}

export const getAdminLlmLogs = (outcome?: string) =>
  admin<LlmLogs>(`/logs/llm${outcome ? `?outcome=${outcome}` : ''}`);

/** Cost in dollars from millionths of a dollar. */
export const dollars = (micro: number) => `$${(micro / 1_000_000).toFixed(4)}`;
