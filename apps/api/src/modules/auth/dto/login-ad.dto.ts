import { IsNotEmpty, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class LoginAdDto {
  @ApiProperty({
    description: 'Корпоративный логин (sAMAccountName)',
    example: 'ivanov',
  })
  @IsString()
  @IsNotEmpty()
  @MaxLength(100)
  username: string;

  @ApiProperty({
    description: 'Пароль AD',
    example: 'test123',
    minLength: 1,
  })
  @IsString()
  @IsNotEmpty()
  @MinLength(1)
  @MaxLength(200)
  password: string;
}