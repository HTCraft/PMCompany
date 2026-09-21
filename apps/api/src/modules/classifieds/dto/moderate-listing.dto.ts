import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { ListingStatus } from '@prisma/client';

export class ModerateListingDto {
  @IsEnum(ListingStatus)
  status: ListingStatus;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  moderationNote?: string;
}