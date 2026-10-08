import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AddressDto {
  @ApiPropertyOptional({
    description: 'Регион',
    example: 'Московская область',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  region?: string;

  @ApiPropertyOptional({
    description: 'Область',
    example: 'Московская',
    maxLength: 100,
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  province?: string;

  @ApiPropertyOptional({
    description: 'Населённый пункт',
    example: 'Москва',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  locality?: string;

  @ApiPropertyOptional({
    description: 'Улица',
    example: 'Тверская',
    maxLength: 150,
  })
  @IsOptional()
  @IsString()
  @MaxLength(150)
  street?: string;

  @ApiPropertyOptional({
    description: 'Дом',
    example: '1',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  house?: string;

  @ApiPropertyOptional({
    description: 'Корпус',
    example: '2',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  building?: string;

  @ApiPropertyOptional({
    description: 'Строение',
    example: '3',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  structure?: string;

  @ApiPropertyOptional({
    description: 'Квартира',
    example: '10',
    maxLength: 20,
  })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  apartment?: string;
}
