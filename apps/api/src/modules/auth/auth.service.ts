import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  BadRequestException,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import {
  createHash,
  randomBytes,
  randomInt,
  randomUUID,
  timingSafeEqual,
} from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import {
  AuthResult,
  AuthTokens,
  JwtAccessPayload,
  JwtRefreshPayload,
  RegisterResult,
} from './types/auth.types';
import {
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL_DAYS,
} from './auth.constants';
import type { SignOptions } from 'jsonwebtoken';
import { AdService } from './ad/ad.service';
import { MailService } from '../../mail/mail.service';

// Подтверждение email при регистрации
const VERIFICATION_CODE_TTL_MS = 15 * 60 * 1000; // код живёт 15 минут
const VERIFICATION_RESEND_COOLDOWN_MS = 60 * 1000; // повторная отправка — не чаще раза в минуту
const VERIFICATION_MAX_ATTEMPTS = 5; // неверных попыток на один код

// Восстановление пароля
const RESET_TOKEN_TTL_MS = 60 * 60 * 1000; // ссылка живёт 1 час
const RESET_COOLDOWN_MS = 60 * 1000; // запрос ссылки — не чаще раза в минуту

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly rbac: RbacService,
    private readonly ad: AdService,
    private readonly mail: MailService,
  ) {}

  // ============================================================
  // Регистрация
  // ============================================================
  async register(dto: RegisterDto): Promise<RegisterResult> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { emailVerification: true },
    });

    if (existing) {
      // Активный (или заблокированный администратором) аккаунт — как и раньше
      if (existing.isActive || !existing.emailVerification) {
        throw new ConflictException('Пользователь с таким email уже существует');
      }

      // Регистрация ещё ждёт подтверждения: последний регистрант выигрывает —
      // обновляем пароль и высылаем новый код (не чаще раза в минуту).
      const waitSec = this.resendWaitSeconds(
        existing.emailVerification.lastSentAt,
      );
      if (waitSec > 0) {
        throw new HttpException(
          `Код уже отправлен. Повторите через ${waitSec} с`,
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }

      const passwordHash = await bcrypt.hash(dto.password, 10);
      await this.prisma.user.update({
        where: { id: existing.id },
        data: { passwordHash },
      });
      await this.issueVerificationCode(existing.id, existing.email);
      return { requiresVerification: true, email: existing.email };
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    // Аккаунт неактивен, пока email не подтверждён (is_active = false)
    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
        isActive: false,
      },
    });

    try {
      // Назначаем роль "user" и добавляем в группу "everyone"
      await this.rbac.assignRole(user.id, 'user');
      await this.rbac.addToGroup(user.id, 'everyone', 'MEMBER');
      await this.issueVerificationCode(user.id, user.email);
    } catch (e) {
      // Не оставляем «осиротевшего» неактивного пользователя без ролей/кода
      await this.prisma.user
        .delete({ where: { id: user.id } })
        .catch(() => undefined);
      throw e;
    }

    return { requiresVerification: true, email: user.email };
  }

  // ============================================================
  // Подтверждение email
  // ============================================================
  async verifyEmail(
    dto: VerifyEmailDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
      include: { emailVerification: true },
    });

    // Нет пользователя или нет ожидающего подтверждения — один и тот же ответ
    if (!user || !user.emailVerification) {
      throw new BadRequestException('Неверный код или он уже использован');
    }

    // Сначала атомарно списываем попытку, потом сравниваем код —
    // параллельными запросами лимит обойти нельзя
    const v = await this.prisma.emailVerification.update({
      where: { userId: user.id },
      data: { attempts: { increment: 1 } },
    });

    if (v.attempts > VERIFICATION_MAX_ATTEMPTS) {
      throw new BadRequestException(
        'Слишком много неверных попыток. Запросите новый код',
      );
    }
    if (v.expiresAt.getTime() < Date.now()) {
      throw new BadRequestException(
        'Срок действия кода истёк. Запросите новый код',
      );
    }
    if (!this.verificationCodeMatches(user.id, dto.code, v.codeHash)) {
      throw new BadRequestException('Неверный код');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: user.id },
        data: { isActive: true },
      }),
      this.prisma.emailVerification.delete({ where: { userId: user.id } }),
    ]);

    return this.issueTokensAndBuildResult(user.id, meta);
  }

  async resendVerification(email: string): Promise<{ message: string }> {
    // Ответ не зависит от того, есть ли такой email, — чтобы не раскрывать аккаунты
    const generic = {
      message: 'Если email ожидает подтверждения, мы отправили новый код',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { emailVerification: true },
    });
    if (!user || user.isActive || !user.emailVerification) return generic;

    if (this.resendWaitSeconds(user.emailVerification.lastSentAt) > 0) {
      return generic;
    }

    await this.issueVerificationCode(user.id, user.email);
    return generic;
  }

  // ============================================================
  // Восстановление пароля
  // ============================================================
  async forgotPassword(email: string): Promise<{ message: string }> {
    // Ответ не зависит от того, есть ли такой email, — чтобы не раскрывать аккаунты
    const generic = {
      message:
        'Если такой email зарегистрирован, мы отправили на него ссылку для сброса пароля',
    };

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, isActive: true },
    });
    // Неактивным (не подтвердили email или заблокированным) сброс не нужен
    if (!user || !user.isActive) return generic;

    // Не чаще раза в минуту на пользователя
    const last = await this.prisma.passwordResetToken.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });
    if (last && Date.now() - last.createdAt.getTime() < RESET_COOLDOWN_MS) {
      return generic;
    }

    // В БД хранится только хеш; новая ссылка отменяет предыдущие
    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.deleteMany({ where: { userId: user.id } }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: this.hashToken(token),
          expiresAt: new Date(Date.now() + RESET_TOKEN_TTL_MS),
        },
      }),
    ]);

    // Токен — во фрагменте (#): он не уходит на сервер и в Referer
    const baseUrl = (
      this.config.get<string>('appUrl') ?? 'http://localhost:5173'
    ).replace(/\/+$/, '');
    const link = `${baseUrl}/reset-password.html#token=${token}`;

    // Письмо не ждём — время ответа не должно выдавать наличие аккаунта
    void this.mail.sendPasswordResetEmail(user.email, link).catch(() => undefined);

    return generic;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const record = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: this.hashToken(dto.token) },
      include: { user: { select: { isActive: true } } },
    });

    if (
      !record ||
      record.expiresAt.getTime() < Date.now() ||
      !record.user.isActive
    ) {
      throw new BadRequestException(
        'Ссылка недействительна или устарела. Запросите сброс пароля заново',
      );
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: record.userId },
        data: { passwordHash },
      }),
      // ссылка одноразовая (и все прочие ссылки пользователя тоже гасим)
      this.prisma.passwordResetToken.deleteMany({
        where: { userId: record.userId },
      }),
      // завершаем все сессии: старый пароль мог быть скомпрометирован
      this.prisma.refreshToken.updateMany({
        where: { userId: record.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
    ]);

    return { message: 'Пароль изменён. Войдите с новым паролем' };
  }

  // ============================================================
  // Вход
  // ============================================================
  async login(
    dto: LoginDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });

    if (!user) {
      // Не раскрываем, что именно неверно — email или пароль
      throw new UnauthorizedException('Неверный email или пароль');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Неверный email или пароль');
    }

    // Статус аккаунта показываем только тому, кто знает пароль
    if (!user.isActive) {
      const pending = await this.prisma.emailVerification.findUnique({
        where: { userId: user.id },
        select: { userId: true },
      });
      if (pending) {
        throw new ForbiddenException({
          message:
            'Email не подтверждён. Подтвердите регистрацию кодом из письма на странице регистрации портала',
          code: 'EMAIL_NOT_VERIFIED',
          email: user.email,
        });
      }
      throw new ForbiddenException('Учётная запись заблокирована');
    }

    return this.issueTokensAndBuildResult(user.id, meta);
  }

  // ============================================================
  // Refresh — ротация токенов
  // ============================================================
  async refresh(
    rawRefreshToken: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const tokenHash = this.hashToken(rawRefreshToken);

    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new UnauthorizedException('Refresh-токен не найден');
    }

    // Токен уже отозван — возможная кража. Отзываем все сессии пользователя.
    if (stored.revokedAt) {
      await this.prisma.refreshToken.updateMany({
        where: { userId: stored.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
      throw new UnauthorizedException(
        'Refresh-токен уже был использован. Все сессии завершены.',
      );
    }

    if (stored.expiresAt < new Date()) {
      throw new UnauthorizedException('Refresh-токен истёк');
    }

    if (!stored.user.isActive) {
      throw new ForbiddenException('Учётная запись заблокирована');
    }

    // Ротация: отзываем текущий, выдаём новый
    await this.prisma.refreshToken.update({
      where: { id: stored.id },
      data: { revokedAt: new Date() },
    });

    return this.issueTokensAndBuildResult(stored.userId, meta);
  }

  // ============================================================
  // Выход — отзыв одного refresh-токена
  // ============================================================
  async logout(rawRefreshToken: string | undefined): Promise<void> {
    if (!rawRefreshToken) return;

    const tokenHash = this.hashToken(rawRefreshToken);
    await this.prisma.refreshToken.updateMany({
      where: { tokenHash, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ============================================================
  // Выход со всех устройств
  // ============================================================
  async logoutAll(userId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  // ============================================================
  // Профиль текущего пользователя (для /auth/me)
  // ============================================================
  async getProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { address: true },
    });
    if (!user) {
      throw new UnauthorizedException('Пользователь не найден');
    }

    const roles = await this.rbac.getUserRoles(userId);
    const permissions = await this.rbac.getUserPermissions(userId);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      middleName: user.middleName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      dateOfBirth: user.dateOfBirth,
      address: user.address,
      roles,
      permissions,
    };
  }

  async loginViaAd(
    dto: { username: string; password: string },
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const adUser = await this.ad.authenticate(dto.username, dto.password);

    if (!adUser) {
      throw new UnauthorizedException('Неверный корпоративный логин или пароль');
    }

    // Ищем или создаём пользователя по email
    let user = await this.prisma.user.findUnique({
      where: { email: adUser.email },
    });

    if (!user) {
      user = await this.prisma.user.create({
        data: {
          email: adUser.email,
          passwordHash: 'AD_NO_PASSWORD',   // локальный вход для таких — запрещён
          firstName: adUser.firstName ?? null,
          lastName: adUser.lastName ?? null,
        },
      });

      await this.rbac.assignRole(user.id, 'user');
      await this.rbac.addToGroup(user.id, 'everyone', 'MEMBER');

      this.logger.log(`Создан пользователь из AD: ${user.email}`);
    } else {
      if (!user.isActive) {
        throw new ForbiddenException('Учётная запись заблокирована');
      }
      // Обновим имя/фамилию, если пришло из AD и в БД пусто
      const patch: { firstName?: string; lastName?: string } = {};
      if (!user.firstName && adUser.firstName) patch.firstName = adUser.firstName;
      if (!user.lastName && adUser.lastName) patch.lastName = adUser.lastName;
      if (Object.keys(patch).length) {
        user = await this.prisma.user.update({ where: { id: user.id }, data: patch });
      }
    }

    return this.issueTokensAndBuildResult(user.id, meta);
  }

  // ============================================================
  // Внутренние методы
  // ============================================================

  private async issueTokensAndBuildResult(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const tokens = await this.issueTokens(userId, meta);

    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const roles = await this.rbac.getUserRoles(userId);
    const permissions = await this.rbac.getUserPermissions(userId);

    return {
      ...tokens,
      user: {
        id: user.id,
        email: user.email,
        firstName: user.firstName,
        lastName: user.lastName,
        roles,
        permissions,
      },
    };
  }

  private async issueTokens(
    userId: string,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthTokens> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    // Access-токен
    const accessPayload: JwtAccessPayload = {
      sub: user.id,
      email: user.email,
      type: 'access',
    };
    // const accessToken = await this.jwt.signAsync(accessPayload, {
    //   secret: this.config.get<string>('jwt.accessSecret'),
    //   expiresIn: this.config.get<string>('jwt.accessExpiresIn') ?? ACCESS_TOKEN_TTL,
    // });
    const accessToken = await this.jwt.signAsync(accessPayload, {
      secret: this.config.get<string>('jwt.accessSecret'),
      expiresIn: (this.config.get<string>('jwt.accessExpiresIn') ??
        '15m') as SignOptions['expiresIn'],
    });

    // Refresh-токен — генерируем случайный raw, храним его хеш
    const jti = randomUUID();
    const rawRefreshToken = `${jti}.${randomUUID()}.${randomUUID()}`;
    const tokenHash = this.hashToken(rawRefreshToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + REFRESH_TOKEN_TTL_DAYS);

    await this.prisma.refreshToken.create({
      data: {
        userId: user.id,
        tokenHash,
        expiresAt,
        userAgent: meta.userAgent,
        ipAddress: meta.ipAddress,
      },
    });

    return { accessToken, refreshToken: rawRefreshToken };
  }

  // ============================================================
  // Коды подтверждения email
  // ============================================================
  private async issueVerificationCode(
    userId: string,
    email: string,
  ): Promise<void> {
    const code = randomInt(0, 1_000_000).toString().padStart(6, '0');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + VERIFICATION_CODE_TTL_MS);
    const codeHash = this.hashVerificationCode(userId, code);

    await this.prisma.emailVerification.upsert({
      where: { userId },
      create: { userId, codeHash, expiresAt, lastSentAt: now },
      update: { codeHash, expiresAt, attempts: 0, lastSentAt: now },
    });

    // Письмо не ждём: время ответа не должно зависеть от SMTP (и выдавать,
    // есть ли такой аккаунт). Ошибки SMTP MailService только логирует,
    // код можно запросить повторно.
    void this.mail.sendVerificationEmail(email, code).catch(() => undefined);
  }

  private hashVerificationCode(userId: string, code: string): string {
    return createHash('sha256').update(`${userId}:${code}`).digest('hex');
  }

  private verificationCodeMatches(
    userId: string,
    code: string,
    expectedHash: string,
  ): boolean {
    const actual = Buffer.from(this.hashVerificationCode(userId, code), 'hex');
    const expected = Buffer.from(expectedHash, 'hex');
    return actual.length === expected.length && timingSafeEqual(actual, expected);
  }

  private resendWaitSeconds(lastSentAt: Date): number {
    const left =
      lastSentAt.getTime() + VERIFICATION_RESEND_COOLDOWN_MS - Date.now();
    return left > 0 ? Math.ceil(left / 1000) : 0;
  }

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }
}
