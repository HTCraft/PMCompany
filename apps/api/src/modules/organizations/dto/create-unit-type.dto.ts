import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, Length, Min } from 'class-validator';

export class CreateUnitTypeDto {
  @ApiProperty({ example: 'department' })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: 'Отдел' })
  @IsString()
  @Length(2, 100)
  displayName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'Уровень по умолчанию' })
  @IsInt()
  @Min(0)
  @IsOptional()
  defaultLevel?: number;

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
