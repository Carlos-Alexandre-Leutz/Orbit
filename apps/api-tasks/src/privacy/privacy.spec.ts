import 'reflect-metadata';
import { redactDeep, redactInput, redactText } from './redactor';
import { RedactingLogger } from './redacting-logger';
import { retentionRules } from './retention-policy';
import { RetentionService } from './retention.service';

describe('redactText', () => {
  it.each([
    [
      'write to ana.silva+shop@example.com.br please',
      'write to [email] please',
    ],
    ['my CPF is 123.456.789-09 ok', 'my CPF is [cpf] ok'],
    ['the CNPJ 12.345.678/0001-95 pays', 'the CNPJ [cnpj] pays'],
    ['call (48) 99999-1234 now', 'call [phone] now'],
    ['call +55 48 99999-1234 now', 'call [phone] now'],
    ['card 4111 1111 1111 1111 expires', 'card [card] expires'],
    ['Authorization: Bearer abcdefghijklmnop1234', 'Authorization: [secret]'],
    ['key sk_test_abcdefghij1234567890', 'key [secret]'],
  ])('takes personal data out of %j', (text, expected) => {
    expect(redactText(text)).toBe(expected);
  });

  it('leaves ordinary text, prices, dates and ids alone', () => {
    const text =
      'Order 3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11 costs 1250 cents, ships 2026-12-01 in 3 to 7 days';
    expect(redactText(text)).toBe(text);
  });

  it('does not take a long number that is not a card', () => {
    expect(redactText('reference 1234567890123456')).toBe(
      'reference 1234567890123456',
    );
  });
});

describe('redactDeep', () => {
  it('redacts every string and replaces secret fields', () => {
    const out = redactDeep({
      note: 'mail me at a@b.co',
      password: 'hunter2',
      nested: [{ cardToken: 'tok_1', qty: 2 }],
      at: new Date(0),
    });
    expect(out).toEqual({
      note: 'mail me at [email]',
      password: '[secret]',
      nested: [{ cardToken: '[secret]', qty: 2 }],
      at: new Date(0),
    });
  });
});

describe('redactInput', () => {
  it('redacts what a person typed and keeps tool results as they are', () => {
    const out = redactInput({
      system: 'You help a seller.',
      messages: [
        { role: 'user' as const, content: 'my e-mail is a@b.co' },
        { role: 'assistant' as const, content: 'I wrote to a@b.co' },
        {
          role: 'user' as const,
          content:
            '<tool_result tool="store.info">contact joao@loja.com</tool_result>',
        },
      ],
    });
    expect(out.messages.map((m) => m.content)).toEqual([
      'my e-mail is [email]',
      'I wrote to [email]',
      '<tool_result tool="store.info">contact joao@loja.com</tool_result>',
    ]);
  });
});

describe('RedactingLogger', () => {
  it('writes no address or token', () => {
    const lines: string[] = [];
    const spy = jest
      .spyOn(process.stdout, 'write')
      .mockImplementation((chunk: string | Uint8Array) => {
        lines.push(String(chunk));
        return true;
      });
    const logger = new RedactingLogger('Test');
    logger.log('Could not send to ana@example.com');
    logger.error('failed for bob@example.com', 'stack at carol@example.com');
    spy.mockRestore();
    const text = lines.join('');
    expect(text).not.toMatch(/@example\.com/);
    expect(text).toContain('[email]');
  });
});

describe('retention rules', () => {
  it('reads the days from the environment and falls back on a bad value', () => {
    expect(retentionRules({ RETENTION_LLM_CALL_DAYS: '7' }).llmCalls.days).toBe(
      7,
    );
    expect(retentionRules({ RETENTION_LLM_CALL_DAYS: 'x' }).llmCalls.days).toBe(
      90,
    );
    expect(retentionRules({}).auditLog).toMatchObject({
      action: 'keep',
      days: null,
    });
  });
});

describe('RetentionService', () => {
  const now = new Date('2026-12-01T12:00:00Z');

  function build() {
    const count = (n: number) => jest.fn().mockResolvedValue({ count: n });
    const prisma = {
      user: { deleteMany: count(2), updateMany: count(1) },
      toolRun: { deleteMany: count(3) },
      approval: { deleteMany: count(4) },
      llmCall: { deleteMany: count(5) },
      productView: { deleteMany: count(6) },
    };
    return { prisma, service: new RetentionService(prisma as never) };
  }

  it('applies each rule and reports how many rows went', async () => {
    const { service } = build();
    await expect(service.run(now, {})).resolves.toEqual({
      anonymousAccounts: 2,
      passwordResetTokens: 1,
      toolRuns: 3,
      approvals: 4,
      llmCalls: 5,
      productViews: 6,
    });
  });

  it('keeps accounts with orders, runs still going and approvals still waiting', async () => {
    const { prisma, service } = build();
    await service.run(now, {});
    expect(prisma.user.deleteMany).toHaveBeenCalledWith({
      where: {
        isAnonymous: true,
        expiresAt: { lt: now },
        orders: { none: {} },
      },
    });
    expect(prisma.toolRun.deleteMany.mock.calls[0][0].where.status).toEqual({
      in: ['COMPLETED', 'FAILED'],
    });
    expect(prisma.approval.deleteMany.mock.calls[0][0].where.status).toEqual({
      not: 'PENDING',
    });
  });

  it('cuts at the number of days of each rule', async () => {
    const { prisma, service } = build();
    await service.run(now, { RETENTION_LLM_CALL_DAYS: '10' });
    const cut = prisma.llmCall.deleteMany.mock.calls[0][0].where.createdAt
      .lt as Date;
    expect(cut.toISOString()).toBe('2026-11-21T12:00:00.000Z');
  });
});
