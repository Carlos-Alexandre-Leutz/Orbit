/**
 * Personal data that must not reach a log or a prompt: what a person types, such as an e-mail, a phone, a
 * CPF, a card number, or a secret that slipped into a message. Each match becomes a short tag
 * (`[email]`, `[phone]`...), so a reader still sees that something was there.
 *
 * The rules are deliberately plain patterns, not a model: a pattern is predictable and testable, and it
 * cannot leak the text to a third party. It will not catch a name or a free-text address, which is why
 * tools keep names and addresses out of what they send to the audit log in the first place.
 */
const RULES: {
  tag: string;
  pattern: RegExp;
  accept?: (match: string) => boolean;
}[] = [
  // Secrets first, so a token is not half-eaten by the phone rule.
  { tag: 'secret', pattern: /\bBearer\s+[A-Za-z0-9._~+/=-]{16,}/g },
  {
    tag: 'secret',
    pattern: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g,
  },
  {
    tag: 'secret',
    pattern:
      /\b(?:sk|pk|rk)_(?:live|test)_[A-Za-z0-9]{10,}|\bAIza[A-Za-z0-9_-]{30,}|\bAPP_USR-[A-Za-z0-9-]{20,}|\bTEST-[A-Za-z0-9-]{20,}/g,
  },
  {
    tag: 'email',
    pattern:
      /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
  },
  // 13 to 19 digits, with spaces or dashes between groups, and a valid Luhn sum: a card, not a long id.
  {
    tag: 'card',
    pattern: /\b(?:\d[ -]?){12,18}\d\b/g,
    accept: (match) => luhn(match.replace(/\D/g, '')),
  },
  { tag: 'cnpj', pattern: /\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g },
  { tag: 'cpf', pattern: /\b\d{3}\.?\d{3}\.?\d{3}-?\d{2}\b/g },
  // A phone: an optional +country, an optional area code, then 8 or 9 digits, with the usual separators.
  {
    tag: 'phone',
    pattern:
      /(?<![\w.])(?:\+\d{1,3}[\s.-]?)?(?:\(\d{2,3}\)|\d{2,3})?[\s.-]?\d{4,5}[\s.-]\d{4}(?![\w.])/g,
  },
];

function luhn(digits: string): boolean {
  if (digits.length < 13 || digits.length > 19) return false;
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let digit = Number(digits[digits.length - 1 - i]);
    if (i % 2 === 1) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
  }
  return sum % 10 === 0;
}

/** The text with every piece of personal data replaced by its tag. */
export function redactText(text: string): string {
  let result = text;
  for (const { tag, pattern, accept } of RULES) {
    result = result.replace(pattern, (match) =>
      accept && !accept(match) ? match : `[${tag}]`,
    );
  }
  return result;
}

/** Keys whose value is never kept, whatever it looks like. */
const SECRET_KEYS =
  /pass(word)?|secret|token|authorization|api[-_]?key|card(number|token)?$|cvv|credentials/i;

/**
 * A copy of a JSON value with every string redacted and every secret-looking field replaced. Numbers,
 * booleans and ids pass through, so an audit entry or a log line keeps its meaning.
 */
export function redactDeep<T>(value: T, depth = 0): T {
  if (depth > 8) return '[truncated]' as T;
  if (typeof value === 'string') return redactText(value) as T;
  if (Array.isArray(value)) {
    return value.map((item) => redactDeep(item, depth + 1)) as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [
        key,
        SECRET_KEYS.test(key) ? '[secret]' : redactDeep(item, depth + 1),
      ]),
    ) as T;
  }
  return value;
}

/**
 * What goes to a model: the person's own messages and the system text are redacted. A tool result is data
 * the store produced (wrapped in `<tool_result>` by the agent loop), so it is left as it is: it holds what
 * the store shows to anyone, such as its contact e-mail, which the assistant must be able to answer with.
 */
export function redactInput<
  T extends { system?: string; messages: { role: string; content: string }[] },
>(input: T): T {
  return {
    ...input,
    ...(input.system === undefined ? {} : { system: redactText(input.system) }),
    messages: input.messages.map((message) =>
      message.role === 'user' && message.content.startsWith('<tool_result')
        ? message
        : { ...message, content: redactText(message.content) },
    ),
  };
}
