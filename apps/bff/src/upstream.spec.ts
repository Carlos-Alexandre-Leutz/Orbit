import { HttpException } from '@nestjs/common';
import { of, throwError } from 'rxjs';
import { callStoreApi } from './upstream';

const failing = (status: number | undefined, data?: unknown) =>
  ({
    get: () =>
      throwError(() => ({ response: status ? { status, data } : undefined })),
  }) as never;

async function caught(http: never): Promise<HttpException> {
  try {
    await callStoreApi(http, 'get', '/x', { fallback: 'Could not load' });
  } catch (error) {
    return error as HttpException;
  }
  throw new Error('expected a failure');
}

describe('callStoreApi errors', () => {
  it('passes the code and the message of the store API', async () => {
    const error = await caught(
      failing(409, { message: 'Cart is empty', code: 'EMPTY_CART' }),
    );
    expect(error.getStatus()).toBe(409);
    expect(error.getResponse()).toEqual({
      statusCode: 409,
      code: 'EMPTY_CART',
      message: 'Cart is empty',
    });
  });

  it('names the status when the answer has no code', async () => {
    const error = await caught(failing(429, { message: 'Slow down' }));
    expect(error.getResponse()).toMatchObject({ code: 'RATE_LIMITED' });
  });

  it('answers 502 with the fallback when the API is unreachable', async () => {
    const error = await caught(failing(undefined));
    expect(error.getStatus()).toBe(502);
    expect(error.getResponse()).toEqual({
      statusCode: 502,
      code: 'INTERNAL_ERROR',
      message: 'Could not load',
    });
  });

  it('returns the data on success', async () => {
    const http = { get: () => of({ data: { ok: true } }) } as never;
    await expect(
      callStoreApi(http, 'get', '/x', { fallback: 'x' }),
    ).resolves.toEqual({ ok: true });
  });
});
