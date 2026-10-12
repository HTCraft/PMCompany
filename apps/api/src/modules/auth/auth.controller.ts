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
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { REFRESH_COOKIE_NAME, REFRESH_TOKEN_TTL_DAYS } from './auth.constants';
import { AuthResult } from './types/auth.types';
import { ThrottlerGuard } from '@nestjs/throttler';

@ApiTags('Auth')
@UseGuards(ThrottlerGuard)
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @Public()
  @Post('register')
  async register(
    @Body() dto: RegisterDto,
    @Req() req: Request,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.auth.register(dto, this.extractMeta(req));
    this.setRefreshCookie(res, result.refreshToken);
    return this.stripRefresh(result);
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
    const raw = req.cookies?.[REFRESH_COOKIE_NAME];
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
    const raw = req.cookies?.[REFRESH_COOKIE_NAME];
    await this.auth.logout(raw);
    res.clearCookie(REFRESH_COOKIE_NAME, { path: '/api/auth' });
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

  private setRefreshCookie(res: Response, token: string) {
    res.cookie(REFRESH_COOKIE_NAME, token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === 'production',
      sameSite: 'none',
      path: '/api/auth',
      maxAge: REFRESH_TOKEN_TTL_DAYS * 24 * 60 * 60 * 1000,
    });
  }

  /** Возвращает клиенту всё, кроме самого refresh-токена. */
  private stripRefresh(result: AuthResult) {
    const { refreshToken, ...rest } = result;
    return rest;
  }
}
