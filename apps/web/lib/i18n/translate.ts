import type { Messages, MessageKey } from './catalog';

export type Params = Record<string, string | number>;
export type Translator = (key: MessageKey, params?: Params) => string;

/** Fills the `{name}` placeholders of a message; a placeholder with no value is left as written. */
export function format(message: string, params: Params = {}): string {
  return message.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in params ? String(params[name]) : whole,
  );
}

export function createTranslator(messages: Messages): Translator {
  return (key, params) => format(messages[key] ?? key, params);
}
