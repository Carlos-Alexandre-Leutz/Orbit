import { BadRequestException } from '@nestjs/common';
import { toErrorBody } from '../errors/http-error.filter';
import {
  currentLanguage,
  languageFromHeader,
  runWithLanguage,
} from './language';
import { translateValidationMessage } from './validation-messages';

describe('language of a request', () => {
  it('reads the first language Orbit speaks from Accept-Language', () => {
    expect(languageFromHeader('pt-BR,pt;q=0.9,en;q=0.8')).toBe('pt-BR');
    expect(languageFromHeader('fr, en;q=0.5')).toBe('en');
    expect(languageFromHeader(undefined)).toBe('en');
  });

  it('is English outside a request and the request language inside one', () => {
    expect(currentLanguage()).toBe('en');
    expect(runWithLanguage('pt-BR', () => currentLanguage())).toBe('pt-BR');
  });
});

describe('validation messages', () => {
  it('translates the common rules into Portuguese', () => {
    expect(translateValidationMessage('email must be an email', 'pt-BR')).toBe(
      'email deve ser um e-mail válido',
    );
    expect(
      translateValidationMessage(
        'password must be longer than or equal to 8 characters',
        'pt-BR',
      ),
    ).toBe('password deve ter pelo menos 8 caracteres');
  });

  it('keeps English as it is, and a message without an entry too', () => {
    expect(translateValidationMessage('email must be an email', 'en')).toBe(
      'email must be an email',
    );
    expect(translateValidationMessage('something odd', 'pt-BR')).toBe(
      'something odd',
    );
  });

  it('translates the list of an invalid request, not the message of a service', () => {
    const invalid = new BadRequestException([
      'email must be an email',
      'name must be a string',
    ]);
    expect(toErrorBody(invalid, 'pt-BR').message).toBe(
      'email deve ser um e-mail válido; name deve ser um texto',
    );
    expect(
      toErrorBody(new BadRequestException('Invalid slug'), 'pt-BR').message,
    ).toBe('Invalid slug');
  });
});
