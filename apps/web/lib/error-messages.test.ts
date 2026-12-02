import { describe, expect, it } from 'vitest';
import { errorFromResponse, errorMessage } from './error-messages';

describe('errorMessage', () => {
  it('keeps the message of a specific refusal', () => {
    expect(
      errorMessage(
        { code: 'EMPTY_CART', message: 'Your cart is empty.' },
        'fallback',
      ),
    ).toBe('Your cart is empty.');
  });

  it('replaces the message of a generic code with a plain sentence', () => {
    expect(
      errorMessage({ code: 'INTERNAL_ERROR', message: 'ECONNRESET' }, 'x'),
    ).toBe('Something went wrong on our side. Please try again.');
    expect(errorMessage({ code: 'RATE_LIMITED' }, 'x')).toContain('Too many');
  });

  it('joins validation messages', () => {
    expect(errorMessage({ message: ['a is short', 'b is low'] }, 'x')).toBe(
      'a is short; b is low',
    );
  });

  it('uses the fallback when there is nothing to show', () => {
    expect(errorMessage(null, 'Try again.')).toBe('Try again.');
    expect(errorMessage({ message: '  ' }, 'Try again.')).toBe('Try again.');
    expect(errorMessage('text', 'Try again.')).toBe('Try again.');
  });
});

describe('errorFromResponse', () => {
  it('reads the body of a failed answer', async () => {
    const response = new Response(
      JSON.stringify({ code: 'CONFLICT', message: 'Already exists.' }),
      { status: 409 },
    );
    expect(await errorFromResponse(response, 'x')).toBe('Already exists.');
  });

  it('survives a body that is not JSON', async () => {
    expect(
      await errorFromResponse(new Response('<html>', { status: 502 }), 'Down.'),
    ).toBe('Down.');
  });
});
