import { describe, expect, it } from 'vitest';
import { clientIp, limited, SlidingLimiter } from './rate-limit';
import { securityHeaders } from './security-headers';

describe('SlidingLimiter', () => {
  it('lets the first requests through, refuses the rest and forgets after the window', () => {
    let now = 0;
    const limiter = new SlidingLimiter(2, 1000, () => now);
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(true);
    expect(limiter.allow('a')).toBe(false);
    expect(limiter.allow('b')).toBe(true);
    now = 1001;
    expect(limiter.allow('a')).toBe(true);
  });
});

describe('clientIp', () => {
  const headers = (init: Record<string, string>) => new Headers(init);

  it('takes the first address the proxy reported', () => {
    expect(
      clientIp(headers({ 'x-forwarded-for': '203.0.113.9, 10.0.0.2' })),
    ).toBe('203.0.113.9');
    expect(clientIp(headers({ 'x-real-ip': '198.51.100.4' }))).toBe(
      '198.51.100.4',
    );
    expect(clientIp(headers({}))).toBe('unknown');
  });
});

describe('limited', () => {
  const request = (ip: string) =>
    ({ headers: new Headers({ 'x-forwarded-for': ip }) }) as Pick<
      Request,
      'headers'
    >;

  it('answers 429 with a stable code after too many password reset requests', async () => {
    const ip = '192.0.2.77';
    for (let i = 0; i < 5; i++) {
      expect(limited('forgotPassword', request(ip), {})).toBeNull();
    }
    const refused = limited('forgotPassword', request(ip), {});
    expect(refused?.status).toBe(429);
    expect(await refused?.json()).toMatchObject({ code: 'RATE_LIMITED' });
    // Another address is not affected.
    expect(limited('forgotPassword', request('192.0.2.78'), {})).toBeNull();
  });

  it('does not lock a developer out when there is no proxy, but does in production', () => {
    const bare = { headers: new Headers() } as Pick<Request, 'headers'>;
    for (let i = 0; i < 50; i++) {
      expect(
        limited('storeChat', bare, { NODE_ENV: 'development' }),
      ).toBeNull();
    }
    let blocked = false;
    for (let i = 0; i < 70; i++) {
      blocked ||=
        limited('storeChat', bare, { NODE_ENV: 'production' }) !== null;
    }
    expect(blocked).toBe(true);
  });
});

describe('securityHeaders', () => {
  it('always stops sniffing, framing and long referrers', () => {
    const names = securityHeaders({}).map((h) => h.key);
    expect(names).toEqual(
      expect.arrayContaining([
        'X-Content-Type-Options',
        'X-Frame-Options',
        'Referrer-Policy',
        'Permissions-Policy',
      ]),
    );
    expect(names).not.toContain('Strict-Transport-Security');
  });

  it('adds HSTS in production only', () => {
    expect(
      securityHeaders({ NODE_ENV: 'production' }).map((h) => h.key),
    ).toContain('Strict-Transport-Security');
  });
});
