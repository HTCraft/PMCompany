import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcrypt';
import { createHash, randomUUID } from 'crypto';
import { PrismaService } from '../../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import {
  AuthResult,
  AuthTokens,
  JwtAccessPayload,
  JwtRefreshPayload,
} from './types/auth.types';
import {
  ACCESS_TOKEN_TTL,
  REFRESH_TOKEN_TTL_DAYS,
} from './auth.constants';
import type { SignOptions } from 'jsonwebtoken';
import { AdService } from './ad/ad.service';

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly rbac: RbacService,
    private readonly ad: AdService,
  ) {}

  // ============================================================
  // Регистрация
  // ============================================================
  async register(
    dto: RegisterDto,
    meta: { userAgent?: string; ipAddress?: string },
  ): Promise<AuthResult> {
    const existing = await this.prisma.user.findUnique({
      where: { email: dto.email },
    });
    if (existing) {
      throw new ConflictException('Пользователь с таким email уже существует');
    }

    const passwordHash = await bcrypt.hash(dto.password, 10);

    const user = await this.prisma.user.create({
      data: {
        email: dto.email,
        passwordHash,
      },
    });

    // Назначаем роль "user" и добавляем в группу "everyone"
    await this.rbac.assignRole(user.id, 'user');
    await this.rbac.addToGroup(user.id, 'everyone', 'MEMBER');

    return this.issueTokensAndBuildResult(user.id, meta);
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

    if (!user.isActive) {
      throw new ForbiddenException('Учётная запись заблокирована');
    }

    const passwordMatches = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!passwordMatches) {
      throw new UnauthorizedException('Неверный email или пароль');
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

  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }
}
