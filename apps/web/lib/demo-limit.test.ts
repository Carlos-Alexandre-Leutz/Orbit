import { describe, expect, it } from 'vitest';
import { clientAddress, DemoLimiter, demoAllowed } from './demo-limit';

describe('DemoLimiter', () => {
  it('lets a few starts through, refuses the next and forgets after the window', () => {
    let now = 0;
    const limiter = new DemoLimiter(2, 1000, () => now);
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(false);
    expect(limiter.allow('b')).toBe(true);
    now = 1001;
    expect(limiter.allow('a')).toBe(true);
  });
});

describe('demoAllowed', () => {
  const headers = (ip?: string) =>
    new Headers(ip ? { 'x-forwarded-for': `${ip}, 10.0.0.1` } : {});

  it('reads the address the proxy reported', () => {
    expect(clientAddress(headers('203.0.113.7'))).toBe('203.0.113.7');
    expect(clientAddress(headers())).toBe('unknown');
  });

  it('allows three demos an hour from one address and not a fourth', () => {
    const results = [1, 2, 3, 4].map(() =>
      demoAllowed(headers('198.51.100.9'), {}),
    );
    expect(results).toEqual([true, true, true, false]);
    expect(demoAllowed(headers('198.51.100.10'), {})).toBe(true);
  });

  it('does not lock a developer out without a proxy, but limits the unknown address in production', () => {
    for (let i = 0; i < 10; i++) expect(demoAllowed(headers(), {})).toBe(true);
    const prod = [1, 2, 3, 4].map(() =>
      demoAllowed(headers(), { NODE_ENV: 'production' }),
    );
    expect(prod).toEqual([true, true, true, false]);
  });
});
