import { NextResponse } from 'next/server';
import { bffRequest, messageOf } from '@/lib/bff';
import { getCurrentUser, sessionToken } from '@/lib/auth';
import { demoAllowed } from '@/lib/demo-limit';
import {
  SESSION_COOKIE,
  sessionCookieOptions,
  tokenMaxAge,
} from '@/lib/session';

interface DemoSession {
  accessToken: string;
  store: { slug: string; name: string };
  expiresAt: string;
}

/**
 * "Try without signing up": asks the API for a temporary seller with an invented store, keeps its token in the
 * cookie like any login, and answers with where to go. A visitor with a live demo gets it back. Limited per address here and by the API for everyone.
 */
export async function POST(request: Request) {
  // A visitor who already has a live demo goes back to it: no new store, and it does not count against the limit.
  if (await sessionToken()) {
    const current = await getCurrentUser();
    if (current?.isAnonymous && current.role === 'SELLER' && current.store) {
      return NextResponse.json({ store: current.store, reused: true });
    }
  }
  if (!demoAllowed(request.headers)) {
    return NextResponse.json(
      {
        statusCode: 429,
        code: 'RATE_LIMITED',
        message:
          'You started a few demos already. Please try again in an hour or create an account.',
      },
      { status: 429, headers: { 'Retry-After': '3600' } },
    );
  }
  const result = await bffRequest<DemoSession>('/demo/start', {
    method: 'POST',
  });
  if (!result.ok) {
    return NextResponse.json(
      { message: messageOf(result.data, 'The demo could not be started') },
      { status: result.status },
    );
  }
  const { accessToken, store, expiresAt } = result.data;
  const response = NextResponse.json({ store, expiresAt }, { status: 200 });
  response.cookies.set(
    SESSION_COOKIE,
    accessToken,
    sessionCookieOptions(process.env.APP_URL, tokenMaxAge(accessToken)),
  );
  return response;
}
