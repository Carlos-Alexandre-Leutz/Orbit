import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { currentLanguage, type Language } from '../i18n/language';
import { translateValidationMessage } from '../i18n/validation-messages';

/** A stable name for each status, for an error that did not choose its own code. */
const CODE_OF_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  402: 'PAYMENT_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  413: 'PAYLOAD_TOO_LARGE',
  422: 'UNPROCESSABLE',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

export const GENERIC_ERROR = 'Something went wrong. Please try again.';

export interface ApiErrorBody {
  statusCode: number;
  /** Stable: a client may switch on it. The message may be reworded. */
  code: string;
  /** Safe to show to a person. */
  message: string;
  [extra: string]: unknown;
}

export function codeOfStatus(status: number): string {
  return CODE_OF_STATUS[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'ERROR');
}

/** One shape for every error: `statusCode`, a stable `code` and a safe `message`. Extra fields a service added stay. */
export function toErrorBody(
  exception: unknown,
  language: Language = 'en',
): ApiErrorBody {
  if (!(exception instanceof HttpException)) {
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: GENERIC_ERROR,
    };
  }
  const statusCode = exception.getStatus();
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return { statusCode, code: codeOfStatus(statusCode), message: response };
  }
  const {
    message,
    code,
    error: _name,
    ...extra
  } = response as {
    message?: string | string[];
    code?: string;
    error?: string;
  };
  void _name;
  return {
    ...extra,
    statusCode,
    code: typeof code === 'string' ? code : codeOfStatus(statusCode),
    // A list is the validation of the input: its messages follow the language of the request.
    message: Array.isArray(message)
      ? message.map((m) => translateValidationMessage(m, language)).join('; ')
      : (message ?? exception.message),
  };
}

/**
 * Answers every error in the same shape and keeps the cause of an unexpected one out of the answer: the
 * stack goes to the log, the person gets a sentence.
 */
@Catch()
export class HttpErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger(HttpErrorFilter.name);

  catch(exception: unknown, host: ArgumentsHost) {
    const body = toErrorBody(exception, currentLanguage());
    if (!(exception instanceof HttpException)) {
      this.logger.error(
        exception instanceof Error ? exception.stack : String(exception),
      );
    }
    host
      .switchToHttp()
      .getResponse<Response>()
      .status(body.statusCode)
      .json(body);
  }
}
