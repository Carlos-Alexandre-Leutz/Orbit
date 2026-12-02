/** The shape every API answer has when it fails (`statusCode`, a stable `code` and a safe `message`). */
export interface ApiErrorBody {
  statusCode?: number;
  code?: string;
  message?: string | string[];
}

/**
 * What to tell the person for the codes that carry no detail worth showing. A code the API sends with its
 * own message (`EMPTY_CART`, an out-of-stock refusal...) keeps that message, which already says what to do.
 */
const GENERIC: Record<string, string> = {
  INTERNAL_ERROR: 'Something went wrong on our side. Please try again.',
  SERVICE_UNAVAILABLE:
    'This service is not available right now. Please try again in a moment.',
  RATE_LIMITED: 'Too many attempts. Wait a minute and try again.',
  UNAUTHORIZED: 'Your session ended. Sign in again to continue.',
  PAYLOAD_TOO_LARGE: 'That file is too large.',
};

function readMessage(message: string | string[] | undefined): string | null {
  const text = Array.isArray(message) ? message.join('; ') : message;
  return text?.trim() ? text : null;
}

/** The sentence to show for a failed API answer; `fallback` covers an answer with nothing usable in it. */
export function errorMessage(data: unknown, fallback: string): string {
  const body = (
    typeof data === 'object' && data !== null ? data : {}
  ) as ApiErrorBody;
  if (body.code && GENERIC[body.code]) return GENERIC[body.code]!;
  return readMessage(body.message) ?? fallback;
}

/** Reads a failed `fetch` answer and returns the sentence to show. Never throws. */
export async function errorFromResponse(
  response: Response,
  fallback: string,
): Promise<string> {
  const data: unknown = await response.json().catch(() => null);
  return errorMessage(data, fallback);
}

/** What to show when the request itself could not be made. */
export const NETWORK_ERROR =
  'The server is not reachable. Check your connection and try again.';
