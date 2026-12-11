import { runWithLanguage } from '../i18n/language';
import {
  BadRequestException,
  ConflictException,
  HttpException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { AuthService, hashResetToken } from './auth.service';

const SECRET = 'a-test-secret-that-is-long-enough-1234';

function makeUser(overrides: Record<string, unknown> = {}) {
  return {
    id: 'u1',
    email: 'ana@example.com',
    name: 'Ana',
    password: bcrypt.hashSync('correct-password', 4),
    role: 'CUSTOMER',
    isAnonymous: false,
    language: 'en',
    expiresAt: null,
    passwordResetToken: 'secret-reset-token',
    passwordResetExpires: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe('AuthService', () => {
  let users: Map<string, ReturnType<typeof makeUser>>;
  let service: AuthService;
  let jwt: JwtService;
  const prisma = {
    store: { findUnique: jest.fn().mockResolvedValue(null) },
    user: {
      deleteMany: jest.fn().mockResolvedValue({ count: 3 }),
      findUnique: jest.fn(({ where }) =>
        Promise.resolve(users.get(where.email) ?? null),
      ),
      create: jest.fn(({ data }) => {
        const user = makeUser({ ...data, id: 'new-id' });
        users.set(user.email, user);
        return Promise.resolve(user);
      }),
    },
  };

  beforeEach(() => {
    users = new Map();
    jest.clearAllMocks();
    jwt = new JwtService({ secret: SECRET, signOptions: { expiresIn: 60 } });
    service = new AuthService(prisma as never, {} as never, jwt);
  });

  describe('register', () => {
    it('creates a customer and returns a signed session', async () => {
      const session = await service.register({
        email: 'ana@example.com',
        name: 'Ana',
        password: 'a-good-password',
      });
      const payload = await jwt.verifyAsync(session.accessToken);
      expect(payload.sub).toBe('new-id');
      expect(payload.role).toBe('CUSTOMER');
      expect(payload.exp - payload.iat).toBe(60);
      expect(session.user.role).toBe('CUSTOMER');
    });

    it('ignores a role sent by the caller', async () => {
      await service.register({
        email: 'evil@example.com',
        password: 'a-good-password',
        role: 'ADMIN',
      } as never);
      expect(prisma.user.create.mock.calls[0][0].data.role).toBe('CUSTOMER');
    });

    it('stores a hash, never the password', async () => {
      await service.register({
        email: 'ana@example.com',
        password: 'a-good-password',
      });
      const stored = prisma.user.create.mock.calls[0][0].data.password;
      expect(stored).not.toBe('a-good-password');
      expect(await bcrypt.compare('a-good-password', stored)).toBe(true);
    });

    it('never returns the password hash or the reset fields', async () => {
      const session = await service.register({
        email: 'ana@example.com',
        password: 'a-good-password',
      });
      expect(Object.keys(session.user).sort()).toEqual(
        ['createdAt', 'email', 'id', 'isAnonymous', 'name', 'role'].sort(),
      );
    });

    it('answers conflict for a duplicate e-mail', async () => {
      users.set('ana@example.com', makeUser());
      await expect(
        service.register({
          email: 'ana@example.com',
          password: 'a-good-password',
        }),
      ).rejects.toBeInstanceOf(ConflictException);
    });
  });

  describe('register as a seller', () => {
    const seller = {
      email: 'joao@example.com',
      password: 'a-good-password',
      accountType: 'SELLER' as const,
      storeName: 'Loja do João',
    };

    it('creates the seller and the store in one statement, with a link from the name', async () => {
      const session = await service.register(seller);
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.role).toBe('SELLER');
      expect(data.store).toEqual({
        create: { name: 'Loja do João', slug: 'loja-do-joao' },
      });
      const payload = await jwt.verifyAsync(session.accessToken);
      expect(payload.role).toBe('SELLER');
    });

    it('uses the link the seller chose', async () => {
      await service.register({ ...seller, storeSlug: 'joao-shop' });
      expect(prisma.user.create.mock.calls[0][0].data.store.create.slug).toBe(
        'joao-shop',
      );
    });

    it('needs a store name', async () => {
      await expect(
        service.register({ ...seller, storeName: '  ' }),
      ).rejects.toBeInstanceOf(BadRequestException);
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it.each(['login', 'Bad Link', 'ab'])(
      'refuses the link %s',
      async (slug) => {
        await expect(
          service.register({ ...seller, storeSlug: slug }),
        ).rejects.toBeInstanceOf(BadRequestException);
        expect(prisma.user.create).not.toHaveBeenCalled();
      },
    );

    it('answers conflict when the link is already taken', async () => {
      prisma.store.findUnique.mockResolvedValueOnce({ id: 's1' });
      await expect(service.register(seller)).rejects.toBeInstanceOf(
        ConflictException,
      );
      expect(prisma.user.create).not.toHaveBeenCalled();
    });

    it('does not create a store for a customer, even if a store name is sent', async () => {
      await service.register({
        email: 'ana@example.com',
        password: 'a-good-password',
        storeName: 'Sneaky',
      });
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data.role).toBe('CUSTOMER');
      expect(data.store).toBeUndefined();
    });
  });

  describe('me', () => {
    it("returns the seller's store, and null for a customer", async () => {
      prisma.user.findUnique.mockResolvedValueOnce(
        makeUser({
          role: 'SELLER',
          store: { slug: 'loja', name: 'Loja', id: 's1' },
        }),
      );
      expect(await service.me('u1')).toMatchObject({
        role: 'SELLER',
        store: { slug: 'loja', name: 'Loja' },
      });
      prisma.user.findUnique.mockResolvedValueOnce(makeUser());
      expect(await service.me('u1')).toMatchObject({ store: null });
    });

    it('never returns the store id or the password hash', async () => {
      prisma.user.findUnique.mockResolvedValueOnce(
        makeUser({
          role: 'SELLER',
          store: { slug: 'loja', name: 'Loja', id: 's1' },
        }),
      );
      const me = await service.me('u1');
      expect(JSON.stringify(me)).not.toContain('s1');
      expect(me).not.toHaveProperty('password');
    });
  });

  describe('forgotPassword', () => {
    const generic = 'Se o e-mail estiver cadastrado, enviaremos as instruções.';

    beforeEach(() => {
      (prisma.user as Record<string, unknown>).update = jest
        .fn()
        .mockResolvedValue(undefined);
    });

    it('answers 503 (not 500) when the e-mail fails to send', async () => {
      users.set('ana@example.com', makeUser());
      const mail = {
        sendPasswordReset: jest.fn().mockRejectedValue(new Error('SMTP down')),
      };
      service = new AuthService(prisma as never, mail as never, jwt);
      await expect(
        service.forgotPassword('ana@example.com'),
      ).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(mail.sendPasswordReset).toHaveBeenCalledTimes(1);
    });

    it('answers the same text and sends nothing for an unknown e-mail', async () => {
      const mail = { sendPasswordReset: jest.fn() };
      service = new AuthService(prisma as never, mail as never, jwt);
      await expect(service.forgotPassword('no@example.com')).resolves.toEqual({
        message: generic,
      });
      expect(mail.sendPasswordReset).not.toHaveBeenCalled();
    });
  });

  describe('abuse limits', () => {
    const wrong = { email: 'ana@example.com', password: 'nope' };
    const right = { email: 'ana@example.com', password: 'correct-password' };

    it('refuses with 429 after 5 wrong passwords, even for the right one', async () => {
      users.set('ana@example.com', makeUser());
      for (let i = 0; i < 5; i += 1) {
        await expect(service.login(wrong)).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
      }
      const refused = await service.login(right).catch((e: unknown) => e);
      expect(refused).toBeInstanceOf(HttpException);
      expect((refused as HttpException).getStatus()).toBe(429);
    });

    it('counts the e-mail without regard to case or spaces', async () => {
      for (let i = 0; i < 5; i += 1) {
        await service
          .login({
            email: i % 2 ? 'ANA@example.com' : ' ana@example.com',
            password: 'x',
          })
          .catch(() => undefined);
      }
      await expect(service.login(wrong)).rejects.toMatchObject({ status: 429 });
    });

    it('clears the failures after a right password', async () => {
      users.set('ana@example.com', makeUser());
      for (let i = 0; i < 4; i += 1) await service.login(wrong).catch(() => 0);
      await service.login(right);
      for (let i = 0; i < 4; i += 1) {
        await expect(service.login(wrong)).rejects.toBeInstanceOf(
          UnauthorizedException,
        );
      }
    });

    it('limits forgot-password per e-mail, known or not', async () => {
      for (let i = 0; i < 3; i += 1)
        await service.forgotPassword('no@example.com');
      await expect(
        service.forgotPassword('no@example.com'),
      ).rejects.toMatchObject({
        status: 429,
      });
    });

    it('limits sign-ups per e-mail', async () => {
      const body = {
        email: 'ana@example.com',
        name: 'Ana',
        password: 'a-long-password',
      };
      for (let i = 0; i < 5; i += 1) {
        await service.register(body as never).catch(() => undefined);
      }
      await expect(service.register(body as never)).rejects.toMatchObject({
        status: 429,
      });
    });
  });

  describe('reset token storage', () => {
    it('stores only the hash and accepts the e-mailed token', async () => {
      const update = jest.fn().mockResolvedValue(undefined);
      const findFirst = jest.fn();
      Object.assign(prisma.user, { update, findFirst });
      users.set('ana@example.com', makeUser());
      const mail = {
        sendPasswordReset: jest.fn().mockResolvedValue(undefined),
      };
      service = new AuthService(prisma as never, mail as never, jwt);

      await service.forgotPassword('ana@example.com');
      const emailed = mail.sendPasswordReset.mock.calls[0][1] as string;
      const stored = update.mock.calls[0][0].data.passwordResetToken as string;
      expect(stored).not.toBe(emailed);
      expect(stored).toBe(hashResetToken(emailed));

      findFirst.mockResolvedValue(
        makeUser({
          passwordResetToken: stored,
          passwordResetExpires: new Date(Date.now() + 60000),
        }),
      );
      await service.resetPassword({
        token: emailed,
        newPassword: 'new-password-1',
      });
      expect(findFirst).toHaveBeenCalledWith({
        where: { passwordResetToken: stored },
      });
    });
  });

  describe('login', () => {
    it('saves the language of the device that signs in', async () => {
      users.set('ana@example.com', makeUser());
      const update = jest.fn(({ data }) =>
        Promise.resolve(makeUser({ language: data.language })),
      );
      Object.assign(prisma.user, { update });
      await runWithLanguage('pt-BR', () =>
        service.login({
          email: 'ana@example.com',
          password: 'correct-password',
        }),
      );
      expect(update).toHaveBeenCalledWith({
        where: { id: 'u1' },
        data: { language: 'pt-BR' },
      });
    });

    it('returns a session for the right password', async () => {
      users.set('ana@example.com', makeUser({ role: 'SELLER' }));
      const session = await service.login({
        email: 'ana@example.com',
        password: 'correct-password',
      });
      const payload = await jwt.verifyAsync(session.accessToken);
      expect(payload).toMatchObject({ sub: 'u1', role: 'SELLER' });
    });

    it('gives the same error for a wrong password and an unknown e-mail', async () => {
      users.set('ana@example.com', makeUser());
      const failure = async (email: string) => {
        try {
          await service.login({ email, password: 'nope' });
        } catch (error) {
          return error;
        }
      };
      const wrong = await failure('ana@example.com');
      const unknown = await failure('ghost@example.com');
      expect(wrong).toBeInstanceOf(UnauthorizedException);
      expect(unknown).toBeInstanceOf(UnauthorizedException);
      expect((wrong as Error).message).toBe((unknown as Error).message);
    });

    it('does not let an anonymous account log in with a password', async () => {
      users.set(
        'anon@anonymous.orbit.invalid',
        makeUser({
          email: 'anon@anonymous.orbit.invalid',
          isAnonymous: true,
        }),
      );
      await expect(
        service.login({
          email: 'anon@anonymous.orbit.invalid',
          password: 'correct-password',
        }),
      ).rejects.toBeInstanceOf(UnauthorizedException);
    });
  });

  describe('anonymous visitors', () => {
    afterEach(() => {
      delete process.env.ANONYMOUS_TTL_HOURS;
    });

    it('creates a temporary customer whose token lasts as long as the account', async () => {
      process.env.ANONYMOUS_TTL_HOURS = '2';
      const session = await service.createAnonymous();
      const data = prisma.user.create.mock.calls[0][0].data;
      expect(data).toMatchObject({ role: 'CUSTOMER', isAnonymous: true });
      expect(data.email).toMatch(/^anon-.+@anonymous\.orbit\.invalid$/);
      expect((data.expiresAt as Date).getTime() - Date.now()).toBeGreaterThan(
        2 * 3600 * 1000 - 5000,
      );
      const payload = await jwt.verifyAsync(session.accessToken);
      expect(payload.exp - payload.iat).toBe(2 * 3600);
      expect(session.user.isAnonymous).toBe(true);
    });

    it('defaults to 24 hours', async () => {
      const session = await service.createAnonymous();
      const payload = await jwt.verifyAsync(session.accessToken);
      expect(payload.exp - payload.iat).toBe(24 * 3600);
    });

    it('gives each visitor a different account', async () => {
      await service.createAnonymous();
      await service.createAnonymous();
      const [a, b] = prisma.user.create.mock.calls.map((c) => c[0].data.email);
      expect(a).not.toBe(b);
    });

    it('refuses the session of an expired anonymous account', async () => {
      const expired = makeUser({
        id: 'a1',
        isAnonymous: true,
        expiresAt: new Date(Date.now() - 1000),
      });
      prisma.user.findUnique.mockResolvedValueOnce(expired);
      await expect(service.me('a1')).rejects.toBeInstanceOf(
        UnauthorizedException,
      );
    });

    it('still serves an anonymous account that has not expired', async () => {
      const live = makeUser({
        id: 'a1',
        isAnonymous: true,
        expiresAt: new Date(Date.now() + 60000),
      });
      prisma.user.findUnique.mockResolvedValueOnce(live);
      await expect(service.me('a1')).resolves.toMatchObject({ id: 'a1' });
    });

    it('deletes only expired anonymous accounts', async () => {
      await expect(service.deleteExpiredAnonymous()).resolves.toBe(3);
      const where = prisma.user.deleteMany.mock.calls[0][0].where;
      expect(where.isAnonymous).toBe(true);
      expect(where.expiresAt.lt).toBeInstanceOf(Date);
    });
  });
});
