import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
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
} from 'class-validator';

export class CreateListingDto {
  @ApiProperty({ example: 'Продам 2-комнатную квартиру' })
  @IsString()
  @Length(3, 200)
  title: string;

  @ApiProperty()
  @IsString()
  @Length(10, 20000)
  description: string;

  @ApiProperty({ description: 'ID категории (ListingCategory.id)' })
  @IsUUID()
  categoryId: string;

  @ApiPropertyOptional({ description: 'Цена. Если не указана — null' })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @IsOptional()
  price?: number;

  @ApiPropertyOptional({ default: 'RUB', example: 'RUB' })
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

  @ApiPropertyOptional({ example: 'Москва, р-н Арбат' })
  @IsString()
  @Length(1, 200)
  @IsOptional()
  location?: string;
}
