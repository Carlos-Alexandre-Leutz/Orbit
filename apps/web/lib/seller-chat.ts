import {
  MAX_HISTORY,
  recentHistory,
  type StoreChatMessage,
} from './store-chat';

export { MAX_HISTORY, recentHistory };
export type { StoreChatMessage };

export const MAX_SELLER_MESSAGE_CHARS = 2000;

export interface PendingApproval {
  id: string;
  summary: string;
  amountCents: number | null;
  needsAmountConfirmation: boolean;
  status: string;
}

export type SellerAnswer =
  | { ok: true; text: string; approvalId: string | null }
  | { ok: false; text: string };

function messageOf(data: { message?: string | string[] }): string | undefined {
  return Array.isArray(data.message) ? data.message.join(', ') : data.message;
}

/**
 * Asks the assistant of the seller's panel. The page talks to the web server's `/api/bff` route, which adds
 * the session. Returns the answer and the approval it is waiting for, or a sentence to show on failure.
 */
export async function askSeller(
  message: string,
  history: StoreChatMessage[],
  fetcher: typeof fetch = fetch,
): Promise<SellerAnswer> {
  try {
    const response = await fetcher('/api/bff/seller/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        message: message.slice(0, MAX_SELLER_MESSAGE_CHARS),
        history: recentHistory(history),
      }),
    });
    const data = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
      approvalId?: string | null;
    };
    const text = messageOf(data);
    if (response.ok && text) {
      return { ok: true, text, approvalId: data.approvalId ?? null };
    }
    if (response.status === 429) {
      return {
        ok: false,
        text: text ?? 'Too many questions for now. Please try again later.',
      };
    }
    return { ok: false, text: 'The assistant is not available right now.' };
  } catch {
    return { ok: false, text: 'The assistant could not be reached.' };
  }
}

/** What waits for the seller: cards proposed in the chat, and cards from a scheduled report. */
export async function loadPendingApprovals(
  fetcher: typeof fetch = fetch,
): Promise<PendingApproval[]> {
  try {
    const response = await fetcher('/api/bff/approvals');
    if (!response.ok) return [];
    const data = (await response.json()) as PendingApproval[];
    return Array.isArray(data)
      ? data.filter((a) => a.status === 'PENDING')
      : [];
  } catch {
    return [];
  }
}

export async function loadApproval(
  id: string,
  fetcher: typeof fetch = fetch,
): Promise<PendingApproval | null> {
  try {
    const response = await fetcher(
      `/api/bff/approvals/${encodeURIComponent(id)}`,
    );
    if (!response.ok) return null;
    return (await response.json()) as PendingApproval;
  } catch {
    return null;
  }
}

/** Approves (which runs the change) or rejects an approval; returns a sentence for the chat. */
export async function decideApproval(
  id: string,
  decision: 'approve' | 'reject',
  confirmAmountCents?: number,
  fetcher: typeof fetch = fetch,
): Promise<{ ok: boolean; text: string }> {
  try {
    const response = await fetcher(
      `/api/bff/approvals/${encodeURIComponent(id)}/${decision}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(
          decision === 'approve' ? { confirmAmountCents } : {},
        ),
      },
    );
    const data = (await response.json().catch(() => ({}))) as {
      message?: string | string[];
      result?: { ok?: boolean; error?: { message?: string } };
    };
    if (!response.ok) {
      return {
        ok: false,
        text: messageOf(data) ?? 'Could not complete this decision.',
      };
    }
    if (decision === 'reject') return { ok: true, text: 'Change rejected.' };
    if (data.result && data.result.ok === false) {
      return {
        ok: false,
        text: data.result.error?.message ?? 'The change could not be made.',
      };
    }
    return { ok: true, text: 'Done. The change was made.' };
  } catch {
    return { ok: false, text: 'Could not reach the server.' };
  }
}
