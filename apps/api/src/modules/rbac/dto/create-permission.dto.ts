import { IsString, IsOptional, MaxLength } from 'class-validator';

export class CreatePermissionDto {
  @IsString()
  @MaxLength(100)
  name: string;

  @IsString()
  @MaxLength(150)
  displayName: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}