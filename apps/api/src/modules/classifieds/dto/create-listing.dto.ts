import {
  IsString,
  IsOptional,
  IsNumber,
  IsEmail,
  Min,
  Max,
  MinLength,
  MaxLength,
  IsIn,
  IsUUID
} from 'class-validator';
import { Type } from 'class-transformer';

export class CreateListingDto {
   @IsUUID()
  categoryId: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  description: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(9999999999.99)
  price?: number;

  @IsOptional()
  @IsString()
  @IsIn(['RUB', 'USD', 'EUR'])
  currency?: string;

  @IsOptional()
  @IsString()
  @MaxLength(30)
  contactPhone?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(200)
  contactEmail?: string;

  @IsOptional()
  @IsString()
  @MaxLength(300)
  location?: string;
}
