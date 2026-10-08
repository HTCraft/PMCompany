import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsOptional,
  IsString,
  IsDateString,
  MaxLength,
  Matches,
} from 'class-validator';

export class UpdateProfileDto {
  @ApiPropertyOptional({
    description: 'Имя',
    example: 'Иван',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  firstName?: string;

  @ApiPropertyOptional({
    description: 'Отчество',
    example: 'Иванович',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  middleName?: string;

  @ApiPropertyOptional({
    description: 'Фамилия',
    example: 'Иванов',
    maxLength: 50,
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  lastName?: string;

  @ApiPropertyOptional({
    description: 'Телефон',
    example: '+7 999 123-45-67',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  @Matches(/^[+\d\s()-]*$/, {
    message: 'Телефон может содержать только цифры, +, -, пробелы и скобки',
  })
  phoneNumber?: string;

  @ApiPropertyOptional({
    description: 'Дата рождения (ISO 8601)',
    example: '1990-01-15',
    format: 'date',
  })
  @IsOptional()
  @IsDateString()
  dateOfBirth?: string;
}
