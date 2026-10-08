import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEmail,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Matches,
  Min,
  ValidateIf,
} from 'class-validator';

export class UpdateListingDto {
  @ApiPropertyOptional()
  @IsString()
  @Length(3, 200)
  @IsOptional()
  title?: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(10, 20000)
  @IsOptional()
  description?: string;

  @ApiPropertyOptional()
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({
    description: 'Цена. null — убрать цену',
    nullable: true,
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  price?: number | null;

  @ApiPropertyOptional()
  @IsString()
  @Length(3, 3)
  @IsOptional()
  currency?: string;

  @ApiPropertyOptional()
  @Matches(/^\+?[0-9]{10,15}$/, { message: 'Некорректный номер телефона' })
  @IsOptional()
  contactPhone?: string;

  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  contactEmail?: string;

  @ApiPropertyOptional()
  @IsString()
  @Length(1, 200)
  @IsOptional()
  location?: string;
}
