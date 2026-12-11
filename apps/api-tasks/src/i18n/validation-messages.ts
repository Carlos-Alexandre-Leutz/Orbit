import type { Language } from './language';

/**
 * The messages class-validator writes in English, in Brazilian Portuguese. A message with no entry stays as it
 * is, so a new rule never breaks: it only shows in English until it is added here.
 */
const PT_BR: [RegExp, (match: RegExpMatchArray) => string][] = [
  [
    /^(\S+) must be an email$/,
    (m) => `${field(m[1])} deve ser um e-mail válido`,
  ],
  [
    /^(\S+) must be longer than or equal to (\d+) characters$/,
    (m) => `${field(m[1])} deve ter pelo menos ${m[2]} caracteres`,
  ],
  [
    /^(\S+) must be shorter than or equal to (\d+) characters$/,
    (m) => `${field(m[1])} deve ter no máximo ${m[2]} caracteres`,
  ],
  [/^(\S+) should not be empty$/, (m) => `${field(m[1])} não pode ficar vazio`],
  [/^(\S+) must be a string$/, (m) => `${field(m[1])} deve ser um texto`],
  [
    /^(\S+) must be a boolean value$/,
    (m) => `${field(m[1])} deve ser verdadeiro ou falso`,
  ],
  [
    /^(\S+) must be an integer number$/,
    (m) => `${field(m[1])} deve ser um número inteiro`,
  ],
  [/^(\S+) must be a number.*$/, (m) => `${field(m[1])} deve ser um número`],
  [
    /^(\S+) must not be less than (-?\d+)$/,
    (m) => `${field(m[1])} não pode ser menor que ${m[2]}`,
  ],
  [
    /^(\S+) must not be greater than (-?\d+)$/,
    (m) => `${field(m[1])} não pode ser maior que ${m[2]}`,
  ],
  [
    /^(\S+) must be one of the following values: (.+)$/,
    (m) => `${field(m[1])} deve ser um destes valores: ${m[2]}`,
  ],
  [/^(\S+) must be an array$/, (m) => `${field(m[1])} deve ser uma lista`],
  [
    /^(\S+) must be a valid ISO 8601 date string$/,
    (m) => `${field(m[1])} deve ser uma data válida`,
  ],
  [
    /^(\S+) must be a URL address$/,
    (m) => `${field(m[1])} deve ser um endereço (URL) válido`,
  ],
  [/^property (\S+) should not exist$/, (m) => `o campo ${m[1]} não é aceito`],
];

/** The field names stay as the API names them: they are what the request used. */
function field(name: string | undefined): string {
  return name ?? '';
}

export function translateValidationMessage(
  message: string,
  language: Language,
): string {
  if (language !== 'pt-BR') return message;
  for (const [pattern, write] of PT_BR) {
    const match = message.match(pattern);
    if (match) return write(match);
  }
  return message;
}
