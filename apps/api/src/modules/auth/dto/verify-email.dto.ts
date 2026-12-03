import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsString, Matches } from 'class-validator';

export class VerifyEmailDto {
  @ApiProperty({ description: 'Email, указанный при регистрации' })
  @IsEmail()
  email: string;

  @ApiProperty({ description: '6-значный код из письма', example: '123456' })
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Код — 6 цифр' })
  code: string;
}
