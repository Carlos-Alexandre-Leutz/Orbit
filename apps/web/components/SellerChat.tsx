'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useEffect, useRef, useState } from 'react';
import {
  askSeller,
  decideApproval,
  loadApproval,
  loadPendingApprovals,
  type PendingApproval,
  type StoreChatMessage,
} from '@/lib/seller-chat';
import { useT } from './I18nProvider';

interface Entry extends StoreChatMessage {
  approval?: PendingApproval | undefined;
  decided?: string | undefined;
}

/**
 * The assistant of the seller's panel: it answers about the store and proposes changes. A change shows as a
 * card with Approve and Reject; nothing is changed until the seller approves. The conversation lives in this
 * page only.
 */
export function SellerChat() {
  const router = useRouter();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [entries, busy, open]);

  // Something may be waiting that the chat did not propose, such as a scheduled report: show it when the chat opens.
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    void loadPendingApprovals().then((pending) => {
      if (cancelled || pending.length === 0) return;
      setEntries((now) => {
        const known = new Set(now.map((e) => e.approval?.id));
        const fresh = pending.filter((a) => !known.has(a.id));
        return fresh.length === 0
          ? now
          : [
              ...now,
              ...fresh.map((approval) => ({
                role: 'assistant' as const,
                content: t('sellerChat.waiting'),
                approval,
              })),
            ];
      });
    });
    return () => {
      cancelled = true;
    };
  }, [open, t]);

  async function send(event: FormEvent) {
    event.preventDefault();
    const question = text.trim();
    if (!question || busy) return;
    const before = entries;
    setEntries([...before, { role: 'user', content: question }]);
    setText('');
    setBusy(true);
    const answer = await askSeller(
      question,
      before,
      undefined,
      t,
    );
    const approval =
      answer.ok && answer.approvalId
        ? await loadApproval(answer.approvalId)
        : null;
    setEntries((now) => [
      ...now,
      {
        role: 'assistant',
        content: answer.text,
        approval: approval ?? undefined,
      },
    ]);
    setBusy(false);
  }

  async function decide(
    index: number,
    decision: 'approve' | 'reject',
    confirmAmountCents?: number,
  ) {
    const approval = entries[index]?.approval;
    if (!approval) return;
    setBusy(true);
    const outcome = await decideApproval(
      approval.id,
      decision,
      confirmAmountCents,
      undefined,
      t,
    );
    setEntries((now) =>
      now.map((e, i) =>
        i === index && (outcome.ok || decision === 'reject')
          ? { ...e, decided: outcome.text }
          : e,
      ),
    );
    if (!outcome.ok) {
      setEntries((now) => [
        ...now,
        { role: 'assistant', content: outcome.text },
      ]);
    } else if (decision === 'approve') {
      // The page behind the chat shows the old numbers until it is read again.
      router.refresh();
    }
    setBusy(false);
  }

  return (
    <>
      {open && (
        <section
          aria-label={t('sellerChat.title')}
          className="fixed bottom-24 right-4 z-40 flex h-[32rem] max-h-[75vh] w-[calc(100vw-2rem)] max-w-md flex-col overflow-hidden rounded-lg border border-neutral-200 bg-white text-neutral-900 shadow-xl"
        >
          <header className="flex items-center justify-between bg-neutral-900 px-4 py-3 text-sm font-semibold text-white">
            <span>{t('sellerChat.title')}</span>
            <button
              type="button"
              aria-label={t('chat.close')}
              onClick={() => setOpen(false)}
              className="rounded px-2 text-lg leading-none"
            >
              ×
            </button>
          </header>
          <div className="flex-1 space-y-2 overflow-y-auto p-3 text-sm">
            {entries.length === 0 && (
              <p className="text-neutral-500">
                {t('sellerChat.intro')}
              </p>
            )}
            {entries.map((e, i) => (
              <div key={i} className={e.role === 'user' ? 'ml-auto' : ''}>
                <p
                  className={`max-w-[90%] whitespace-pre-wrap rounded-lg px-3 py-2 ${
                    e.role === 'user'
                      ? 'ml-auto bg-neutral-900 text-white'
                      : 'bg-neutral-100'
                  }`}
                >
                  {e.content}
                </p>
                {e.approval && (
                  <ApprovalCard
                    approval={e.approval}
                    decided={e.decided}
                    busy={busy}
                    onDecide={(decision, amount) => decide(i, decision, amount)}
                  />
                )}
              </div>
            ))}
            {busy && <p className="text-neutral-500">{t('sellerChat.working')}</p>}
            <div ref={end} />
          </div>
          <form onSubmit={send} className="flex gap-2 border-t p-2">
            <input
              value={text}
              onChange={(e) => setText(e.target.value)}
              maxLength={2000}
              placeholder={t('sellerChat.placeholder')}
              aria-label={t('sellerChat.message')}
              className="min-w-0 flex-1 rounded border border-neutral-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              disabled={busy || !text.trim()}
              className="rounded bg-neutral-900 px-3 py-2 text-sm font-medium text-white disabled:opacity-50"
            >
              {t('chat.send')}
            </button>
          </form>
        </section>
      )}
      <button
        type="button"
        aria-label={open ? t('chat.close') : t('sellerChat.open')}
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="fixed bottom-6 right-6 z-40 flex h-12 w-12 items-center justify-center rounded-full bg-blue-600 text-white shadow-lg focus:outline-none focus:ring-2 focus:ring-offset-2"
      >
        <svg
          viewBox="0 0 24 24"
          className="h-6 w-6"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M12 2c.6 5.4 4.6 9.4 10 10-5.4.6-9.4 4.6-10 10-.6-5.4-4.6-9.4-10-10 5.4-.6 9.4-4.6 10-10Z" />
        </svg>
      </button>
    </>
  );
}

function ApprovalCard({
  approval,
  decided,
  busy,
  onDecide,
}: {
  approval: PendingApproval;
  decided?: string | undefined;
  busy: boolean;
  onDecide: (
    decision: 'approve' | 'reject',
    amountCents?: number,
  ) => void | Promise<void>;
}) {
  const t = useT();
  const [amount, setAmount] = useState('');
  if (decided) {
    return <p className="mt-1 text-xs text-neutral-500">{decided}</p>;
  }
  return (
    <div className="mt-1 max-w-[90%] space-y-2 rounded-lg border border-amber-300 bg-amber-50 p-3">
      <p className="text-xs font-semibold uppercase text-amber-800">
        {t('sellerChat.approvalTitle')}
      </p>
      <p>{approval.summary}</p>
      {approval.needsAmountConfirmation && approval.amountCents !== null && (
        <label className="block text-xs">
          {t('sellerChat.typeAmount')}
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            inputMode="numeric"
            className="mt-1 w-full rounded border border-neutral-300 px-2 py-1"
          />
        </label>
      )}
      <div className="flex gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() =>
            onDecide('approve', amount ? Number(amount) : undefined)
          }
          className="rounded bg-green-600 px-3 py-1 text-white disabled:opacity-50"
        >
          {t('sellerChat.approve')}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => onDecide('reject')}
          className="rounded border border-neutral-400 px-3 py-1 disabled:opacity-50"
        >
          {t('sellerChat.reject')}
        </button>
      </div>
    </div>
  );
}
