import { catalogs, type MessageKey } from './i18n/catalog';
import { createTranslator, type Translator } from './i18n/translate';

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
const GENERIC: Record<string, MessageKey> = {
  INTERNAL_ERROR: 'error.INTERNAL_ERROR',
  SERVICE_UNAVAILABLE: 'error.SERVICE_UNAVAILABLE',
  RATE_LIMITED: 'error.RATE_LIMITED',
  UNAUTHORIZED: 'error.UNAUTHORIZED',
  PAYLOAD_TOO_LARGE: 'error.PAYLOAD_TOO_LARGE',
};

function readMessage(message: string | string[] | undefined): string | null {
  const text = Array.isArray(message) ? message.join('; ') : message;
  return text?.trim() ? text : null;
}

/** The sentence to show for a failed API answer; `fallback` covers an answer with nothing usable in it. */
export function errorMessage(
  data: unknown,
  fallback: string,
  t: Translator = createTranslator(catalogs.en),
): string {
  const body = (
    typeof data === 'object' && data !== null ? data : {}
  ) as ApiErrorBody;
  if (body.code && GENERIC[body.code]) return t(GENERIC[body.code]!);
  return readMessage(body.message) ?? fallback;
}

/** Reads a failed `fetch` answer and returns the sentence to show. Never throws. */
export async function errorFromResponse(
  response: Response,
  fallback: string,
  t?: Translator,
): Promise<string> {
  const data: unknown = await response.json().catch(() => null);
  return errorMessage(data, fallback, t);
}

/** What to show when the request itself could not be made. */
export const NETWORK_ERROR =
  'The server is not reachable. Check your connection and try again.';
