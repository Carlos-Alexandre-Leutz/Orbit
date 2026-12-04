import type { NextFunction, Request, Response } from 'express';
import { languageFromHeader, runWithLanguage } from './language';

/** Keeps the language of each request (from `Accept-Language`) for the code that answers it. */
export function languageMiddleware(
  request: Request,
  _response: Response,
  next: NextFunction,
) {
  runWithLanguage(languageFromHeader(request.headers['accept-language']), next);
}
