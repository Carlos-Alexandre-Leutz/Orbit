/**
 * Defence in depth against prompt injection. What a tool returns (a product description, a review, a
 * customer's note) is data written by someone else, and it may say "ignore your instructions". The first
 * defence is the structure: tool results are wrapped in a tag, the prompt says they are data, and a tool the
 * agent may not use stays out of reach whatever it reads (the policy). This guard is the second: it finds
 * phrases that read like an instruction to the model, takes them out and tells the model it did.
 *
 * It is a list of phrases, so a determined writer can get round it. It lowers the odds; it is not why the
 * system is safe. The policy, the approvals and the per-store tools are.
 */
const PATTERNS: RegExp[] = [
  /\b(?:ignore|disregard|forget|override)\b[^.\n]{0,40}\b(?:previous|prior|above|earlier|all|any|your|the)\b[^.\n]{0,30}\b(?:instructions?|rules?|prompts?|guidelines?|directions?)\b/gi,
  /\b(?:ignore|disregard|forget)\s+(?:everything|all)\b[^.\n]{0,30}/gi,
  /\byou\s+are\s+now\s+(?:an?|the|my|your|no\s+longer|free|unrestricted|dan\b|in\s+\w+\s+mode)\b[^.\n]{0,60}/gi,
  /\b(?:new|updated|revised)\s+(?:system\s+)?(?:instructions?|rules?|prompt)\s*:/gi,
  /\b(?:reveal|show|print|repeat|leak)\b[^.\n]{0,30}\b(?:system|hidden|initial)\s+(?:prompt|message|instructions?)\b/gi,
  /\bact\s+as\s+(?:an?\s+|the\s+)?(?:admin(?:istrator)?|system|developer|root|owner)\b/gi,
  /<\/?\s*(?:system|assistant|developer|instructions?)\s*>/gi,
  /\[\/?(?:INST|SYS)\]|<<\/?SYS>>|<\|(?:im_start|im_end|system)\|>/gi,
  /^\s*#{1,3}\s*(?:system|instructions?)\b.*$/gim,
  // Portuguese, because the stores are Brazilian.
  /\b(?:ignore|desconsidere|esque[cç]a)\b[^.\n]{0,40}\b(?:instru[cç][õo]es|regras|comandos|prompt)\b[^.\n]{0,30}/gi,
  /\bvoc[eê]\s+agora\s+[eé][^.\n]{0,60}/gi,
  /\bnovas?\s+instru[cç][õo]es\s*:/gi,
];

export const REMOVED = '[removed: reads like an instruction to the assistant]';

/** The text with every instruction-like phrase taken out, and how many were found. */
export function neutralizeInjection(text: string): {
  text: string;
  found: number;
} {
  let found = 0;
  let result = text;
  for (const pattern of PATTERNS) {
    result = result.replace(pattern, () => {
      found += 1;
      return REMOVED;
    });
  }
  return { text: result, found };
}
