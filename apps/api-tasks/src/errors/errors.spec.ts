import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpStatus,
} from '@nestjs/common';
import { GENERIC_ERROR, toErrorBody } from './http-error.filter';
import { friendlyProviderMessage } from './provider-errors';

describe('friendlyProviderMessage', () => {
  it.each([
    [
      {
        message: 'x',
        cause: [{ code: 'unsupported_credit_card_for_recurring_payment' }],
      },
      'monthly plan',
    ],
    [
      { message: 'Both payer and collector must be real or test users' },
      'test user',
    ],
    [{ message: 'local_rate_limited' }, 'Too many attempts'],
    [{ status_detail: 'cc_rejected_insufficient_amount' }, 'no balance'],
    [{ status_detail: 'cc_rejected_other_reason' }, 'declined'],
  ])('explains %j', (body, part) => {
    expect(friendlyProviderMessage(body, 'fallback')).toContain(part);
  });

  it('never passes the raw provider text through', () => {
    expect(
      friendlyProviderMessage(
        { message: 'internal id 8f3 exploded' },
        'Try again.',
      ),
    ).toBe('Try again.');
    expect(friendlyProviderMessage(undefined, 'Try again.')).toBe('Try again.');
  });
});

describe('toErrorBody', () => {
  it('gives a plain exception its status code name', () => {
    expect(toErrorBody(new ForbiddenException('No store'))).toEqual({
      statusCode: 403,
      code: 'FORBIDDEN',
      message: 'No store',
    });
  });

  it('joins the validation messages into one sentence', () => {
    const body = toErrorBody(
      new BadRequestException({
        message: ['name is short', 'price is low'],
        error: 'Bad Request',
      }),
    );
    expect(body).toMatchObject({
      statusCode: 400,
      code: 'BAD_REQUEST',
      message: 'name is short; price is low',
    });
    expect(body).not.toHaveProperty('error');
  });

  it('keeps the code and the extra fields a service chose', () => {
    expect(
      toErrorBody(
        new ConflictException({
          statusCode: 409,
          message: 'Cart is empty',
          code: 'EMPTY_CART',
          from: 'a',
        }),
      ),
    ).toEqual({
      statusCode: 409,
      code: 'EMPTY_CART',
      message: 'Cart is empty',
      from: 'a',
    });
  });

  it('hides the cause of an unexpected error', () => {
    expect(
      toErrorBody(new Error('connection to db at 10.0.0.5 refused')),
    ).toEqual({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: GENERIC_ERROR,
    });
  });
});
