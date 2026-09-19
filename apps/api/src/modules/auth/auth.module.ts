import { Module } from '@nestjs/common';
import { JwtModule, JwtModuleOptions  } from '@nestjs/jwt';
import type { SignOptions } from 'jsonwebtoken';
import { PassportModule } from '@nestjs/passport';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { AuthService } from './auth.service';
import { AuthController } from './auth.controller';
import { JwtStrategy } from './strategies/jwt.strategy';

@Module({
  imports: [
    PassportModule,
    // JwtModule.registerAsync({
    //   imports: [ConfigModule],
    //   inject: [ConfigService],
    //   useFactory: (config: ConfigService) => ({
    //     secret: config.get<string>('jwt.accessSecret'),
    //     signOptions: {
    //       expiresIn: config.get<string>('jwt.accessExpiresIn') ?? '15m',
    //     },
    //   }),
    // }),
    JwtModule.registerAsync({
    imports: [ConfigModule],
    inject: [ConfigService],
    useFactory: (config: ConfigService): JwtModuleOptions => ({
      //secret: config.get<string>('jwt.accessSecret'),
      secret: 'e593fac5356109587249d71d7efd49b880a79d861c50d5ac21776f34aeffac4d',
      signOptions: {
        expiresIn: (config.get<string>('jwt.accessExpiresIn') ??
          '15m') as SignOptions['expiresIn'],
      },
    }),
  }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy],
  exports: [AuthService],
})
export class AuthModule {}
