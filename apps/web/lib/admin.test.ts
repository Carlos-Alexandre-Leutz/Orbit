import { describe, expect, it } from 'vitest';
import { auditQuery } from './admin';

describe('auditQuery', () => {
  it('keeps only the filters that have a value', () => {
    expect(auditQuery({ orderId: 'o1', tool: '', from: '2026-12-01' })).toBe(
      '?orderId=o1&from=2026-12-01',
    );
  });

  it('adds the extra parameters and is empty with nothing to say', () => {
    expect(auditQuery({ userId: 'u1' }, { format: 'csv' })).toBe(
      '?userId=u1&format=csv',
    );
    expect(auditQuery({})).toBe('');
  });
});
