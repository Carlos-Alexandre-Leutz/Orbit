import { NextResponse } from 'next/server';

/** Counts events per key inside a sliding window, in memory (one web server; a restart forgets it). */
export class SlidingLimiter {
  private readonly hits = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  /** Records one event and says whether it is within the limit. */
  allow(key: string): boolean {
    const since = this.now() - this.windowMs;
    const recent = (this.hits.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.hits.set(key, recent);
      return false;
    }
    recent.push(this.now());
    this.hits.set(key, recent);
    if (this.hits.size > 10_000) {
      for (const [k, times] of this.hits) {
        if (times.every((t) => t <= since)) this.hits.delete(k);
      }
    }
    return true;
  }
}

/**
 * The address of the person, as the platform in front of the site reports it: the first entry of
 * `X-Forwarded-For` (the proxy appends the real client there), or `X-Real-IP`. Without either it is
 * `unknown`. A request that reaches the site without a proxy can set these headers itself, so this stops
 * ordinary abuse from one address, not someone who forges the header.
 */
export function clientIp(headers: Pick<Headers, 'get'>): string {
  const forwarded = headers.get('x-forwarded-for')?.split(',')[0]?.trim();
  return forwarded || headers.get('x-real-ip')?.trim() || 'unknown';
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

/** Per address and per route. The limits are generous for a person and small for a script. */
const LIMITERS = {
  login: new SlidingLimiter(20, 15 * MINUTE),
  register: new SlidingLimiter(10, HOUR),
  forgotPassword: new SlidingLimiter(5, HOUR),
  resetPassword: new SlidingLimiter(10, HOUR),
  storeChat: new SlidingLimiter(60, HOUR),
};

export type LimitedRoute = keyof typeof LIMITERS;

/** A `429` to answer with when the address is over the limit, or `null` when the request may go on. */
export function limited(
  route: LimitedRoute,
  request: Pick<Request, 'headers'>,
  env: Record<string, string | undefined> = process.env,
): NextResponse | null {
  const ip = clientIp(request.headers);
  // On a developer machine there is no proxy, so everyone is `unknown`: do not lock the developer out.
  if (ip === 'unknown' && env.NODE_ENV !== 'production') return null;
  if (LIMITERS[route].allow(ip)) return null;
  return NextResponse.json(
    {
      statusCode: 429,
      code: 'RATE_LIMITED',
      message: 'Too many attempts. Wait a few minutes and try again.',
    },
    { status: 429, headers: { 'Retry-After': '900' } },
  );
}
