import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AddressDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  locality?: string;

  @IsOptional()
  @IsString()
  @MaxLength(150)
  street?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  house?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  building?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  structure?: string;

  @IsOptional()
  @IsString()
  @MaxLength(20)
  apartment?: string;
}