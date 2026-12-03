import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { VerifyEmailDto } from './dto/verify-email.dto';
import { ResendVerificationDto } from './dto/resend-verification.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { REFRESH_COOKIE_NAME, REFRESH_TOKEN_TTL_DAYS } from './auth.constants';
import { AuthResult } from './types/auth.types';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { ConfigService } from '@nestjs/config';

@ApiTags('Auth')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(
    private readonly auth: AuthService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  register(@Body() dto: RegisterDto) {
    // Аккаунт создаётся неактивным; токены выдаются только после
    // подтверждения email (POST /auth/verify-email)
    return this.auth.register(dto);
  }

  @Public()
  @Post('verify-email')
  @HttpCode(HttpStatus.OK)
  @Throttle({ medium: { limit: 20, ttl: 60000 } })
  async verifyEmail(
    @Body() dto: VerifyEmailDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.verifyEmail(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return this.stripRefresh(result);
  }

  @Public()
  @Post('resend-verification')
  @HttpCode(HttpStatus.OK)
  @Throttle({ medium: { limit: 5, ttl: 60000 } })
  resendVerification(@Body() dto: ResendVerificationDto) {
    return this.auth.resendVerification(dto.email);
  }

  @Public()
  @Post('forgot-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ medium: { limit: 5, ttl: 60000 } })
  forgotPassword(@Body() dto: ForgotPasswordDto) {
    return this.auth.forgotPassword(dto.email);
  }

  @Public()
  @Post('reset-password')
  @HttpCode(HttpStatus.OK)
  @Throttle({ medium: { limit: 10, ttl: 60000 } })
  resetPassword(@Body() dto: ResetPasswordDto) {
    return this.auth.resetPassword(dto);
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(
    @Body() dto: LoginDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.login(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return this.stripRefresh(result);
  }

  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  async refresh(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = req.cookies?.[this.cookieName];
    if (!raw) {
      throw new UnauthorizedException('Refresh-токен отсутствует');
    }

    const result = await this.auth.refresh(raw, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return this.stripRefresh(result);
  }

  @Public()
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const raw = req.cookies?.[this.cookieName];
    await this.auth.logout(raw);
    // Чистим cookie теми же опциями, что и ставили (иначе прод-браузер
    // может не удалить её из-за несовпадения SameSite/Secure/Path).
    res.clearCookie(this.cookieName, this.cookieClearOptions());
  }

  @ApiBearerAuth()
  @Post('logout-all')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logoutAll(@CurrentUser('sub') userId: string) {
    await this.auth.logoutAll(userId);
  }

  @ApiBearerAuth()
  @Get('me')
  me(@CurrentUser('sub') userId: string) {
    return this.auth.getProfile(userId);
  }

  // ============================================================
  // Вспомогательные методы
  // ============================================================

  private extractMeta(req: Request) {
    return {
      userAgent: req.headers['user-agent']?.toString(),
      ipAddress:
        (req.headers['x-forwarded-for']?.toString().split(',')[0] ?? '') ||
        req.socket.remoteAddress,
    };
  }

  /** Возвращает клиенту всё, кроме самого refresh-токена. */
  private stripRefresh(result: AuthResult) {
    const { refreshToken, ...rest } = result;
    return rest;
  }

    // ============================================================
  // Cookie: единый источник опций
  // ============================================================

  private get cookieName(): string {
    return this.config.get<string>('cookie.name') ?? REFRESH_COOKIE_NAME;
  }

  private cookieBaseOptions(): {
    httpOnly: true;
    secure: boolean;
    sameSite: 'lax' | 'strict' | 'none';
    path: string;
    domain?: string;
  } {
    const sameSite =
      (this.config.get<string>('cookie.sameSite') as
        | 'lax'
        | 'strict'
        | 'none') ?? 'lax';
    const domain = this.config.get<string>('cookie.domain');
    return {
      httpOnly: true,
      secure: this.config.get<boolean>('cookie.secure') === true,
      sameSite,
      path: this.config.get<string>('cookie.path') ?? '/api/auth',
      ...(domain ? { domain } : {}),
    };
  }

  private setRefreshCookie(res: Response, token: string) {
    res.cookie(this.cookieName, token, {
      ...this.cookieBaseOptions(),
      maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    });
  }

  private cookieClearOptions() {
    // clearCookie поддерживает те же поля, кроме maxAge.
    return this.cookieBaseOptions();
  }
}
