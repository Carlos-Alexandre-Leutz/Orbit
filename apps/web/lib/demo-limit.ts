/** Counts starts per address inside a sliding window, in memory (one web server; a restart forgets it). */
export class DemoLimiter {
  private readonly starts = new Map<string, number[]>();

  constructor(
    private readonly max: number,
    private readonly windowMs: number,
    private readonly now: () => number = Date.now,
  ) {}

  allow(key: string): boolean {
    const since = this.now() - this.windowMs;
    const recent = (this.starts.get(key) ?? []).filter((t) => t > since);
    if (recent.length >= this.max) {
      this.starts.set(key, recent);
      return false;
    }
    recent.push(this.now());
    this.starts.set(key, recent);
    if (this.starts.size > 5000) {
      for (const [k, times] of this.starts) {
        if (times.every((t) => t <= since)) this.starts.delete(k);
      }
    }
    return true;
  }
}

/**
 * The address of the visitor as the platform in front of the site reports it (the first `X-Forwarded-For`
 * entry). Without a proxy (a developer machine) it is `unknown`, which is not limited. A request that reaches
 * the site without the proxy can forge the header: this stops ordinary abuse from one address, not a forger.
 */
export function clientAddress(headers: Pick<Headers, 'get'>): string {
  return (
    headers.get('x-forwarded-for')?.split(',')[0]?.trim() ||
    headers.get('x-real-ip')?.trim() ||
    'unknown'
  );
}

/** Three demos an hour from one address is plenty for a person and little for a script. */
const perAddress = new DemoLimiter(3, 3_600_000);

export function demoAllowed(
  headers: Pick<Headers, 'get'>,
  env: Record<string, string | undefined> = process.env,
): boolean {
  const address = clientAddress(headers);
  if (address === 'unknown' && env.NODE_ENV !== 'production') return true;
  return perAddress.allow(address);
}
