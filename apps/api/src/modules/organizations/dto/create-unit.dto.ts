import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsInt, IsOptional, IsString, IsUUID, Length, Min } from 'class-validator';

export class CreateUnitDto {
  @ApiProperty({ example: 'sales-dept' })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: 'Отдел продаж' })
  @IsString()
  @Length(2, 200)
  displayName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({ description: 'ID родительского подразделения' })
  @IsUUID()
  @IsOptional()
  parentId?: string;

  @ApiProperty({ description: 'ID компании (корневого узла)' })
  @IsUUID()
  companyId: string;

  @ApiProperty({ description: 'ID типа подразделения' })
  @IsUUID()
  typeId: string;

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
