import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
} from 'class-validator';

export class AdminUpdateUserDto {
  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional()
  @Matches(/^\+?[0-9]{10,15}$/)
  @IsOptional()
  phoneNumber?: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(2, 50)
  @IsOptional()
  firstName?: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(2, 50)
  @IsOptional()
  lastName?: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(2, 50)
  @IsOptional()
  middleName?: string;

  @ApiPropertyOptional({ format: 'date' })
  @IsDateString()
  @IsOptional()
  dateOfBirth?: string;

  @ApiPropertyOptional()
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @IsString({ each: true })
  roleIds?: string[];
}
