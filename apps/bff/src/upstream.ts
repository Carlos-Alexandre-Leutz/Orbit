import { HttpException, HttpStatus } from '@nestjs/common';
import { HttpService } from '@nestjs/axios';
import { firstValueFrom } from 'rxjs';
import { currentCorrelationId } from './correlation';
import { currentAcceptLanguage } from './language';

interface UpstreamError {
  response?: {
    status?: number;
    data?: { message?: string | string[]; code?: string };
  };
}

/** The same status names the store API uses, for an answer that has no code of its own. */
const CODE_OF_STATUS: Record<number, string> = {
  400: 'BAD_REQUEST',
  401: 'UNAUTHORIZED',
  402: 'PAYMENT_REQUIRED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  429: 'RATE_LIMITED',
  503: 'SERVICE_UNAVAILABLE',
};

/**
 * Calls the store API for the browser and keeps its status codes (401, 403, 409...).
 * The caller's `Authorization` header goes along, so the API decides who may do what.
 */
export async function callStoreApi(
  http: HttpService,
  method: 'get' | 'post' | 'patch' | 'put' | 'delete',
  path: string,
  options: {
    body?: unknown;
    query?: Record<string, unknown>;
    authorization?: string;
    /** Extra headers to forward, such as a webhook signature. */
    headers?: Record<string, string>;
    fallback: string;
  },
): Promise<unknown> {
  const url = `${process.env.TASKS_API_URL}${path}`;
  const correlationId = currentCorrelationId();
  const acceptLanguage = currentAcceptLanguage();
  const config = {
    headers: {
      ...(correlationId ? { 'X-Correlation-Id': correlationId } : {}),
      ...(acceptLanguage ? { 'Accept-Language': acceptLanguage } : {}),
      ...(options.authorization
        ? { Authorization: options.authorization }
        : {}),
      ...options.headers,
    },
    params: options.query,
  };
  try {
    const response = await firstValueFrom(
      method === 'get' || method === 'delete'
        ? http[method](url, config)
        : http[method](url, options.body, config),
    );
    return response.data as unknown;
  } catch (error) {
    const upstream = (error as UpstreamError).response;
    const status = upstream?.status ?? HttpStatus.BAD_GATEWAY;
    const message = upstream?.data?.message ?? options.fallback;
    // One shape for the browser: the store API's code and message pass through, a missing code gets the status name.
    throw new HttpException(
      {
        statusCode: status,
        code:
          upstream?.data?.code ??
          CODE_OF_STATUS[status] ??
          (status >= 500 ? 'INTERNAL_ERROR' : 'ERROR'),
        message,
      },
      status,
    );
  }
}
