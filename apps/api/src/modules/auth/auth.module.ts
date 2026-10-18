import { Module } from '@nestjs/common';
import { JwtModule, JwtModuleOptions  } from '@nestjs/jwt';
import type { SignOptions } from 'jsonwebtoken';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';
import { AdModule } from './ad/ad.module';

@Module({
  imports: [
    PassportModule,
    JwtModule.registerAsync({
    imports: [ConfigModule],
    inject: [ConfigService],
    useFactory: (config: ConfigService): JwtModuleOptions => ({
      secret: config.get<string>('jwt.accessSecret'),
      signOptions: {
        expiresIn: (config.get<string>('jwt.accessExpiresIn') ??
          '15m') as SignOptions['expiresIn'],
        },
      }),
    }),
    AdModule,
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}
