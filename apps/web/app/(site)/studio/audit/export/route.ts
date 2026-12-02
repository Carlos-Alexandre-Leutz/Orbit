import { NextResponse } from 'next/server';
import { adminPath } from '@/lib/admin';
import { sessionToken } from '@/lib/auth';
import { bffUrl } from '@/lib/config';

/**
 * Downloads the audit trail as a file. A link cannot carry the session token, so the web server asks the
 * BFF for it and hands the file on; the store API checks that the caller is an admin, and this route only
 * exists under the secret address of the owner's area.
 */
export async function GET(request: Request) {
  const base = adminPath();
  const token = await sessionToken();
  if (!base || !token) return new NextResponse('Not found', { status: 404 });
  const { search } = new URL(request.url);
  const upstream = await fetch(`${bffUrl()}/${base}/audit/export${search}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
  }).catch(() => null);
  if (!upstream) {
    return new NextResponse('The server is not reachable', { status: 502 });
  }
  if (!upstream.ok) {
    // An admin check that failed looks like any missing page.
    return new NextResponse('Not found', {
      status: upstream.status === 401 || upstream.status === 403 ? 404 : 502,
    });
  }
  const headers = new Headers();
  for (const name of [
    'content-type',
    'content-disposition',
    'x-audit-truncated',
  ]) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  return new NextResponse(upstream.body, { headers });
}
