import { ConsoleLogger } from '@nestjs/common';
import { redactDeep, redactText } from './redactor';

/**
 * The logger of the API: it writes what Nest's console logger writes, with personal data taken out first.
 * Errors from a provider or a mail server often echo the address or the token they were given, so every
 * message and every extra value passes through the redactor before it reaches the console.
 */
export class RedactingLogger extends ConsoleLogger {
  protected override formatMessage(
    logLevel: Parameters<ConsoleLogger['formatMessage']>[0],
    message: unknown,
    ...rest: [string, string, string, string]
  ) {
    return super.formatMessage(
      logLevel,
      typeof message === 'string' ? redactText(message) : redactDeep(message),
      ...rest,
    );
  }

  override error(message: unknown, ...optional: unknown[]) {
    // The second argument of `error` is a stack trace: it can name the e-mail that failed as well.
    super.error(
      typeof message === 'string' ? redactText(message) : redactDeep(message),
      ...optional.map((item) =>
        typeof item === 'string' ? redactText(item) : item,
      ),
    );
  }
}
