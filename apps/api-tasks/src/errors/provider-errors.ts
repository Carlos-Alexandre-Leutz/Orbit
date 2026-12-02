/** What a payment provider answers when it refuses a request: a message and often a list of causes. */
export interface ProviderErrorBody {
  message?: string;
  error?: string;
  status_detail?: string;
  cause?: { code?: string | number; description?: string }[];
}

/**
 * Plain messages for the refusals a person can act on, by the provider's own code or by a phrase of its
 * message. The first match wins. A refusal not listed here is never passed through: the person gets the
 * fallback, and the provider's text only goes to the log.
 */
const KNOWN: { match: RegExp; message: string }[] = [
  {
    match: /unsupported_credit_card_for_recurring_payment/i,
    message:
      'This card cannot be used for a monthly plan. Try another credit card.',
  },
  {
    match: /both payer and collector must be real or test users/i,
    message:
      'In test mode the billing e-mail must belong to a Mercado Pago test user. Use that e-mail and try again.',
  },
  {
    match: /local_rate_limited|too_many_requests|rate.?limit/i,
    message: 'Too many attempts. Wait a minute and try again.',
  },
  {
    match: /cc_rejected_insufficient_amount/i,
    message: 'The card has no balance for this payment. Try another card.',
  },
  {
    match: /cc_rejected_bad_filled|invalid_(card|security|expiration)/i,
    message: 'Some card details look wrong. Check them and try again.',
  },
  {
    match: /cc_rejected_call_for_authorize/i,
    message:
      'The card issuer needs you to authorize this payment. Call them or try another card.',
  },
  {
    match: /cc_rejected_card_disabled/i,
    message:
      'This card is disabled. Activate it with the issuer or use another.',
  },
  {
    match: /cc_rejected_(high_risk|blacklist)/i,
    message:
      'The payment was not approved for safety reasons. Try another card.',
  },
  {
    match: /cc_rejected_duplicated_payment/i,
    message: 'This payment was already made a moment ago.',
  },
  {
    match: /cc_rejected/i,
    message: 'The card was declined. Try another card.',
  },
];

function haystack(body: ProviderErrorBody | undefined): string {
  if (!body) return '';
  return [
    body.message,
    body.error,
    body.status_detail,
    ...(body.cause ?? []).flatMap((c) => [String(c.code ?? ''), c.description]),
  ]
    .filter((part): part is string => typeof part === 'string' && part !== '')
    .join(' ');
}

/** A message a person can act on, or the fallback; never the provider's raw text. */
export function friendlyProviderMessage(
  body: ProviderErrorBody | undefined,
  fallback: string,
): string {
  const text = haystack(body);
  return KNOWN.find((entry) => entry.match.test(text))?.message ?? fallback;
}
