import { describe, expect, it, vi } from 'vitest';
import {
  askSeller,
  decideApproval,
  loadApproval,
  loadPendingApprovals,
} from './seller-chat';

const reply = (status: number, body: unknown) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));

describe('askSeller', () => {
  it('posts to the seller chat and returns the answer with its approval', async () => {
    const fetcher = vi.fn(() =>
      reply(201, { message: 'Check the card.', approvalId: 'a1' }),
    );
    const out = await askSeller('Add a mug', [], fetcher as never);
    expect(out).toEqual({
      ok: true,
      text: 'Check the card.',
      approvalId: 'a1',
    });
    const [url, init] = fetcher.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe('/api/bff/seller/chat');
    expect(JSON.parse(String(init.body))).toMatchObject({
      message: 'Add a mug',
    });
  });

  it('says so when the limit is reached or the server is down', async () => {
    const limited = await askSeller('x', [], (() =>
      reply(429, { message: 'Too many questions' })) as never);
    expect(limited).toEqual({ ok: false, text: 'Too many questions' });
    const down = await askSeller('x', [], (() => reply(500, {})) as never);
    expect(down.ok).toBe(false);
    const lost = await askSeller('x', [], (() =>
      Promise.reject(new Error('net'))) as never);
    expect(lost).toEqual({
      ok: false,
      text: 'The assistant could not be reached.',
    });
  });
});

describe('approvals', () => {
  it('loads one approval', async () => {
    const approval = { id: 'a1', summary: 'Create a mug' };
    const out = await loadApproval('a1', (() => reply(200, approval)) as never);
    expect(out).toEqual(approval);
    expect(
      await loadApproval('a1', (() => reply(404, {})) as never),
    ).toBeNull();
  });

  it('approves, and reports a change that failed to run', async () => {
    const done = await decideApproval('a1', 'approve', undefined, (() =>
      reply(200, { result: { ok: true } })) as never);
    expect(done).toEqual({ ok: true, text: 'Done. The change was made.' });
    const failed = await decideApproval('a1', 'approve', undefined, (() =>
      reply(200, {
        result: { ok: false, error: { message: 'Not enough stock' } },
      })) as never);
    expect(failed).toEqual({ ok: false, text: 'Not enough stock' });
  });

  it('rejects, and shows an error from the server', async () => {
    expect(
      await decideApproval('a1', 'reject', undefined, (() =>
        reply(200, {})) as never),
    ).toEqual({ ok: true, text: 'Change rejected.' });
    expect(
      await decideApproval('a1', 'approve', 5, (() =>
        reply(400, { message: 'Type the amount' })) as never),
    ).toEqual({ ok: false, text: 'Type the amount' });
  });
});

describe('loadPendingApprovals', () => {
  it('lists only what still waits for the seller', async () => {
    const out = await loadPendingApprovals((() =>
      reply(200, [
        { id: 'a1', status: 'PENDING', summary: 'Send the weekly report' },
        { id: 'a2', status: 'EXECUTED', summary: 'old' },
      ])) as never);
    expect(out.map((a) => a.id)).toEqual(['a1']);
  });

  it('gives nothing when the call fails', async () => {
    expect(await loadPendingApprovals((() => reply(500, {})) as never)).toEqual(
      [],
    );
    expect(
      await loadPendingApprovals((() =>
        Promise.reject(new Error('x'))) as never),
    ).toEqual([]);
  });
});
