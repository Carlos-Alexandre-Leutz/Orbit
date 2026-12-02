import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { csvCell, toCsv, type AuditRow } from './audit-export';
import { AuditExportDto } from './audit-query.dto';
import { AuditQueryService } from './audit-query.service';

const row = (over: Partial<AuditRow> = {}): AuditRow => ({
  id: 'e1',
  occurredAt: new Date('2026-12-01T10:00:00Z'),
  actorId: 'u1',
  actorRole: 'SELLER',
  tool: 'seller.ship_order',
  outcome: 'SUCCESS',
  approverId: null,
  agent: 'seller_agent',
  model: null,
  promptVersion: null,
  correlationId: 'c1',
  parameters: { orderId: 'o1' },
  result: { status: 'SHIPPED' },
  ...over,
});

describe('csv export', () => {
  it('quotes cells with commas, quotes and line breaks', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('two\nlines')).toBe('"two\nlines"');
  });

  it('stops a spreadsheet from running a cell as a formula', () => {
    expect(csvCell('=HYPERLINK("http://x")')).toBe(
      '"\'=HYPERLINK(""http://x"")"',
    );
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@sum')).toBe("'@sum");
  });

  it('writes a header, one line per entry, dates in ISO and objects as JSON', () => {
    const lines = toCsv([row()]).trim().split('\r\n');
    expect(lines[0]).toBe(
      'id,occurredAt,actorId,actorRole,tool,outcome,approverId,agent,model,promptVersion,correlationId,parameters,result',
    );
    expect(lines[1]).toContain('2026-12-01T10:00:00.000Z');
    expect(lines[1]).toContain('"{""orderId"":""o1""}"');
    expect(lines).toHaveLength(2);
  });
});

describe('the filters', () => {
  const service = new AuditQueryService({} as never);

  it('finds an order by the orderId of the parameters or the result', () => {
    expect(service.where({ orderId: 'o1' })).toEqual({
      AND: [
        {
          OR: [
            { parameters: { path: ['orderId'], equals: 'o1' } },
            { result: { path: ['orderId'], equals: 'o1' } },
          ],
        },
      ],
    });
  });

  it('finds a user by who acted or who approved, and a period by from and to', () => {
    const from = new Date('2026-12-01');
    const to = new Date('2026-12-02');
    expect(service.where({ userId: 'u1', from, to })).toEqual({
      AND: [
        { OR: [{ actorId: 'u1' }, { approverId: 'u1' }] },
        { occurredAt: { gte: from, lt: to } },
      ],
    });
    expect(service.where({})).toEqual({});
  });

  it('refuses a filter that is not an id or a known format', () => {
    const bad = plainToInstance(AuditExportDto, {
      orderId: 'not-a-uuid',
      format: 'xml',
      limit: 9999,
    });
    expect(
      validateSync(bad)
        .map((e) => e.property)
        .sort(),
    ).toEqual(['format', 'limit', 'orderId']);
  });
});

describe('paging', () => {
  it('returns a page and the cursor of the next one', async () => {
    const entries = [row({ id: 'a' }), row({ id: 'b' }), row({ id: 'c' })];
    const findMany = jest.fn().mockResolvedValue(entries);
    const service = new AuditQueryService({
      auditEntry: { findMany },
    } as never);
    const page = await service.page({
      limit: 2,
      after: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11',
    });
    expect(page.items.map((r) => r.id)).toEqual(['a', 'b']);
    expect(page.next).toBe('b');
    expect(findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        take: 3,
        skip: 1,
        cursor: { id: '3f2b8c1e-6b0a-4c7e-9d11-2a5b7c9d0e11' },
      }),
    );
  });

  it('has no next page at the end, and says when an export was cut', async () => {
    const findMany = jest.fn().mockResolvedValue([row()]);
    const service = new AuditQueryService({
      auditEntry: { findMany },
    } as never);
    expect((await service.page({})).next).toBeNull();
    findMany.mockResolvedValue(
      Array.from({ length: 5001 }, (_, i) => row({ id: `r${i}` })),
    );
    const all = await service.all({});
    expect(all.rows).toHaveLength(5000);
    expect(all.truncated).toBe(true);
  });
});
