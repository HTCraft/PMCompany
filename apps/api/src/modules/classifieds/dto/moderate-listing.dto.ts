import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ListingStatus } from '@prisma/client';

export class ModerateListingDto {
  @ApiProperty({
    enum: [ListingStatus.PUBLISHED, ListingStatus.REJECTED, ListingStatus.ARCHIVED],
  })
  @IsEnum(ListingStatus)
  status: ListingStatus;

  @ApiPropertyOptional()
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  moderationNote?: string;
}
