import {
  Injectable,
  Logger,
  ServiceUnavailableException,
  ConflictException,
  NotFoundException,
  UnauthorizedException,
  BadRequestException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Prisma, User } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import * as bcrypt from 'bcrypt';
import * as crypto from 'crypto';
import { MailService } from '../mail/mail.service';
import { toPublicUser } from '../users/public-user';
import { LoginDto } from './dto/login.dto';
import { RegisterDto } from './dto/register.dto';
import { SLUG_MESSAGES, checkSlug, slugFromName } from '../stores/store-slug';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { RateLimiter } from './rate-limiter';
import { currentLanguage, isLanguage } from '../i18n/language';

const MINUTE = 60 * 1000;
const TOO_MANY = 'Too many attempts. Wait a few minutes and try again.';
const MAX_LOGIN_FAILURES = 5;

/** The reset token is e-mailed as it is, but only its hash is stored, so a database read gives no working link. */
export function hashResetToken(token: string) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

const emailKey = (email: string) => email.trim().toLowerCase();

const EMAIL_TAKEN =
  'This e-mail already has an Orbit account. Sign in, or use another e-mail.';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly limiter = new RateLimiter();

  constructor(
    private prisma: PrismaService,
    private mailService: MailService,
    private jwt: JwtService,
  ) {}

  async issueSession(user: User) {
    const accessToken = await this.jwt.signAsync({
      sub: user.id,
      role: user.role,
    });
    return { accessToken, user: toPublicUser(user) };
  }

  /**
   * Self-registration creates a customer, or a seller (with the store at once when it is named, or without one).
   * The role is decided here from `accountType`, never copied from the request.
   */
  async register(data: RegisterDto) {
    this.limiter.consume(
      `register:${emailKey(data.email)}`,
      5,
      60 * MINUTE,
      TOO_MANY,
    );
    const exists = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    if (exists) {
      throw new ConflictException(EMAIL_TAKEN);
    }
    const store = await this.storeToCreate(data);
    const isSeller = data.accountType === 'SELLER';
    const joined = isSeller ? null : await this.storeToJoin(data);
    try {
      const user = await this.prisma.user.create({
        data: {
          email: data.email,
          name: data.name,
          language: data.language ?? currentLanguage(),
          password: await bcrypt.hash(data.password, 10),
          role: isSeller ? 'SELLER' : 'CUSTOMER',
          ...(store && { store: { create: store } }),
          ...(joined && {
            storeCustomers: {
              create: {
                storeId: joined.id,
                marketingConsent: data.marketingConsent === true,
                consentAt: data.marketingConsent === true ? new Date() : null,
              },
            },
          }),
        },
        include: { store: true },
      });
      const session = await this.issueSession(user);
      return user.store
        ? {
            ...session,
            store: {
              id: user.store.id,
              slug: user.store.slug,
              name: user.store.name,
            },
          }
        : session;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        const target = error.meta?.target;
        if (Array.isArray(target) && target.includes('slug')) {
          throw new ConflictException('This store link is already taken');
        }
        throw new ConflictException(EMAIL_TAKEN);
      }
      throw error;
    }
  }

  /**
   * An account that names a store becomes a seller, and keeps shopping like before. The role lives in the
   * token, so the caller gets a new session that carries it.
   */
  async becomeSeller(userId: string) {
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { role: 'SELLER' },
    });
    return this.issueSession(user);
  }

  /** The store a new customer joins by signing up inside it; null when they signed up outside a store. */
  private async storeToJoin(data: RegisterDto) {
    if (!data.joinStore) return null;
    const store = await this.prisma.store.findUnique({
      where: { slug: data.joinStore },
    });
    if (!store) {
      throw new NotFoundException('Store not found');
    }
    return store;
  }

  /**
   * The store a new seller gets at sign-up, validated. A seller may sign up without one (the store is named
   * later, in the panel); null for a customer or for that case.
   */
  private async storeToCreate(data: RegisterDto) {
    if (data.accountType !== 'SELLER' || data.storeName === undefined) {
      return null;
    }
    const name = data.storeName?.trim();
    if (!name) {
      throw new BadRequestException('A seller needs a store name');
    }
    const slug = data.storeSlug?.trim() || slugFromName(name);
    const problem = checkSlug(slug);
    if (problem) {
      throw new BadRequestException(SLUG_MESSAGES[problem]);
    }
    const taken = await this.prisma.store.findUnique({ where: { slug } });
    if (taken) {
      throw new ConflictException('This store link is already taken');
    }
    return { name, slug };
  }

  async me(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { store: true },
    });
    if (!user || this.isExpired(user)) {
      throw new UnauthorizedException('Sessão inválida ou expirada');
    }
    // A seller's pages need to know their store; everyone else has none.
    return {
      ...toPublicUser(user),
      store: user.store
        ? { slug: user.store.slug, name: user.store.name }
        : null,
    };
  }

  private isExpired(user: User) {
    return !!user.expiresAt && user.expiresAt.getTime() <= Date.now();
  }

  /**
   * A temporary customer for a visitor who has not registered (the base of demo mode).
   * It has no usable password, so it cannot log in; its token lasts exactly as long as the account.
   */
  async createAnonymous() {
    const ttlHours = Number(process.env.ANONYMOUS_TTL_HOURS) || 24;
    const expiresAt = new Date(Date.now() + ttlHours * 3600 * 1000);
    const user = await this.prisma.user.create({
      data: {
        email: `anon-${crypto.randomUUID()}@anonymous.orbit.invalid`,
        password: await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 10),
        role: 'CUSTOMER',
        isAnonymous: true,
        expiresAt,
      },
    });
    const accessToken = await this.jwt.signAsync(
      { sub: user.id, role: user.role },
      { expiresIn: ttlHours * 3600 },
    );
    return { accessToken, user: toPublicUser(user), expiresAt };
  }

  /** Removes expired anonymous accounts. The retention job (`privacy/retention.service.ts`) does the same on a schedule. */
  async deleteExpiredAnonymous() {
    const { count } = await this.prisma.user.deleteMany({
      where: {
        isAnonymous: true,
        expiresAt: { lt: new Date() },
        // An account with orders is a record of a sale and is kept.
        orders: { none: {} },
      },
    });
    return count;
  }

  async login(data: LoginDto) {
    // Only failures count, and a right password clears them, so the owner of the account is not locked out by
    // their own successful logins. A wrong guess past the limit is refused before the password is even compared.
    const key = `login:${emailKey(data.email)}`;
    this.limiter.refuseIfBlocked(key, MAX_LOGIN_FAILURES, TOO_MANY);
    const user = await this.prisma.user.findUnique({
      where: { email: data.email },
    });
    const valid =
      !!user &&
      !user.isAnonymous &&
      (await bcrypt.compare(data.password, user.password));
    if (!user || !valid) {
      this.limiter.hit(key, 15 * MINUTE);
      throw new UnauthorizedException('Credenciais inválidas');
    }
    this.limiter.reset(key);
    return this.issueSession(await this.rememberLanguage(user));
  }

  /** The language of the device that signs in is the one the e-mails use from then on. */
  private async rememberLanguage(user: User): Promise<User> {
    const language = currentLanguage();
    if (user.language === language) return user;
    try {
      return await this.prisma.user.update({
        where: { id: user.id },
        data: { language },
      });
    } catch (error) {
      this.logger.warn(`Could not save the language: ${String(error)}`);
      return user;
    }
  }

  async forgotPassword(email: string) {
    // Every call counts, for an unknown e-mail too, so the limit cannot tell whether the account exists.
    this.limiter.consume(`forgot:${emailKey(email)}`, 3, 60 * MINUTE, TOO_MANY);
    const user = await this.prisma.user.findUnique({
      where: { email },
    });

    const message = 'Se o e-mail estiver cadastrado, enviaremos as instruções.';
    if (!user) {
      return { message };
    }

    const token = crypto.randomBytes(20).toString('hex');

    const expires = new Date();
    expires.setHours(expires.getHours() + 1);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        passwordResetToken: hashResetToken(token),
        passwordResetExpires: expires,
      },
    });

    // A failure is logged and reported as 503, not 500: the request was fine, the mail service is down.
    // The cost: this answer only happens for an existing account, so it reveals that the account exists.
    try {
      await this.mailService.sendPasswordReset(
        user.email,
        token,
        isLanguage(user.language) ? user.language : currentLanguage(),
      );
    } catch (error) {
      this.logger.error(
        `Could not send the password reset e-mail: ${String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Could not send the e-mail right now. Try again in a few minutes.',
      );
    }

    return { message };
  }

  async resetPassword(data: ResetPasswordDto) {
    const { token, newPassword } = data;

    const user = await this.prisma.user.findFirst({
      where: { passwordResetToken: hashResetToken(token) },
    });

    if (!user) {
      throw new BadRequestException('Token inválido ou expirado');
    }

    if (
      user.passwordResetExpires &&
      new Date() > new Date(user.passwordResetExpires)
    ) {
      throw new BadRequestException('Token expirado');
    }

    const hashedPassword = await bcrypt.hash(newPassword, 10);

    await this.prisma.user.update({
      where: { id: user.id },
      data: {
        password: hashedPassword,
        passwordResetToken: null,
        passwordResetExpires: null,
      },
    });

    return { message: 'Senha alterada com sucesso!' };
  }
}
