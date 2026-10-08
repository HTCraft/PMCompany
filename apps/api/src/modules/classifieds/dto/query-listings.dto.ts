import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsEnum,
  IsIn,
  IsNumber,
  IsOptional,
  IsString,
  Min,
} from 'class-validator';
import { ListingStatus } from '@prisma/client';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class QueryListingsDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Slug категории' })
  @IsString()
  @IsOptional()
  categorySlug?: string;

  @ApiPropertyOptional({ description: 'Минимальная цена' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  priceMin?: number;

  @ApiPropertyOptional({ description: 'Максимальная цена' })
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  @IsOptional()
  priceMax?: number;

  @ApiPropertyOptional({
    enum: ['newest', 'oldest', 'price_asc', 'price_desc', 'popular'],
    default: 'newest',
    description: 'Сортировка',
  })
  @IsIn(['newest', 'oldest', 'price_asc', 'price_desc', 'popular'])
  @IsOptional()
  sort?: 'newest' | 'oldest' | 'price_asc' | 'price_desc' | 'popular';

  @ApiPropertyOptional({
    enum: ListingStatus,
    description: 'Только для админского findAllAdmin',
  })
  @IsEnum(ListingStatus)
  @IsOptional()
  status?: ListingStatus;
}
