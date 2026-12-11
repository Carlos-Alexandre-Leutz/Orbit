import { NextResponse } from 'next/server';
import { bffRequest } from '@/lib/bff';
import { sessionToken } from '@/lib/auth';
import { limited } from '@/lib/rate-limit';
import { getT } from '@/lib/i18n/server';

/** The parts of the BFF that the browser may reach through the web server, which adds the session token. */
const ALLOWED = new Set([
  'products',
  'categories',
  'cart',
  'orders',
  'account',
  'stores',
  'billing',
  'approvals',
  'connectors',
  'seller',
  'conversations',
]);

async function forward(
  request: Request,
  ctx: { params: Promise<{ path: string[] }> },
) {
  const { path } = await ctx.params;
  // The owner's area is reachable only under its secret address, from the environment.
  const secret = process.env.ADMIN_PATH?.trim();
  if (!ALLOWED.has(path[0]) && !(secret && path[0] === secret)) {
    return NextResponse.json(
      { message: (await getT())('common.error.notFound') },
      { status: 404 },
    );
  }
  // The public chat of a store spends the owner's model quota, so one address may not ask without limit.
  if (request.method === 'POST' && path[0] === 'stores' && path[2] === 'chat') {
    const tooMany = limited('storeChat', request);
    if (tooMany) return tooMany;
  }
  const url = new URL(request.url);
  const query = Object.fromEntries(url.searchParams.entries());
  const hasBody = !['GET', 'HEAD', 'DELETE'].includes(request.method);
  const body = hasBody
    ? await request.json().catch(() => undefined)
    : undefined;
  const idempotencyKey = request.headers.get('idempotency-key') ?? undefined;
  const result = await bffRequest(
    `/${path.map(encodeURIComponent).join('/')}`,
    {
      method: request.method,
      body,
      query,
      token: await sessionToken(),
      headers: idempotencyKey
        ? { 'Idempotency-Key': idempotencyKey }
        : undefined,
    },
  );
  if (result.status === 204) return new NextResponse(null, { status: 204 });
  return NextResponse.json(result.data, { status: result.status });
}

export {
  forward as GET,
  forward as POST,
  forward as PATCH,
  forward as PUT,
  forward as DELETE,
};
