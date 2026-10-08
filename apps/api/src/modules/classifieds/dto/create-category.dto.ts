import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  Matches,
  Min,
} from 'class-validator';

export class CreateListingCategoryDto {
  @ApiProperty({ example: 'nedvizhimost' })
  @IsString()
  @Length(2, 100)
  @Matches(/^[a-z0-9-]+$/, {
    message: 'slug может содержать только строчные латинские буквы, цифры и дефис',
  })
  slug: string;

  @ApiProperty({ example: 'Недвижимость' })
  @IsString()
  @Length(2, 200)
  title: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ default: 0 })
  @IsInt()
  @Min(0)
  @IsOptional()
  position?: number;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
