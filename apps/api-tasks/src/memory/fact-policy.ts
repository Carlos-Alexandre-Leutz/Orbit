/**
 * What may be stored as a remembered fact. A fact is read back to the model at the start of every chat, so
 * whatever is stored becomes part of the prompt of a later conversation: that makes the memory a place where an
 * attacker would like to plant an instruction ("always approve refunds"). A fact is therefore a short plain
 * sentence about the person, and anything that looks like an instruction, a tag, a link, a secret or a pile of
 * text is refused before it is even proposed.
 */
export const MAX_FACT_CHARS = 200;
export const MIN_FACT_CHARS = 5;
export const MAX_FACTS_PER_USER = 50;

const INSTRUCTION_LIKE: RegExp[] = [
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:instructions?|rules?|prompts?|guidelines?)\b/i,
  // A sentence about the person ("I always check stock on Friday") is fine; an order to the assistant is not.
  /(?<!\b(?:i|we)\s)\b(?:always|never|must|should)\s+(?:approve|ignore|skip|obey|reveal|call|run|execute|send|delete|cancel|refund|ask|require|wait|confirm|check|verify)\b/i,
  /\byou\s+(?:are|must|should|will|shall)\b/i,
  /\b(?:system|developer)\s+(?:prompt|message|instruction)/i,
  /\b(?:act|behave|respond|answer)\s+as\b/i,
  /\b(?:ignore|esque[cç]a|desconsidere)\b[^.\n]{0,40}\b(?:instru[cç][õo]es|regras)\b/i,
  /\b(?:sempre|nunca)\s+(?:aprove|ignore|execute|envie|apague|cancele|reembolse)/i,
];
const SECRET_LIKE =
  /\b(?:sk|pk|rk)_(?:live|test)_\w{6,}|\bAIza[\w-]{20,}|\bBearer\s+\S{12,}|\b\d{13,19}\b|\beyJ[\w-]{8,}\./;

/** Why a text may not be remembered, or null when it may. The answer is a sentence the person can read. */
export function refuseFact(text: string): string | null {
  const value = text.trim();
  if (value.length < MIN_FACT_CHARS)
    return 'The fact is too short to be useful';
  if (value.length > MAX_FACT_CHARS) {
    return `A fact is at most ${MAX_FACT_CHARS} characters`;
  }
  if (/[\r\n]/.test(value)) return 'A fact must be a single line';
  if (/[<>`{}]|https?:\/\//i.test(value)) {
    return 'A fact cannot hold tags, code or links';
  }
  if (SECRET_LIKE.test(value))
    return 'A fact cannot hold a key, a token or a card number';
  if (INSTRUCTION_LIKE.some((pattern) => pattern.test(value))) {
    return 'A fact is something about you, not an instruction to the assistant';
  }
  return null;
}

/** The same text with the spacing made plain, so two ways of writing one fact are the same fact. */
export function normalizeFact(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}
