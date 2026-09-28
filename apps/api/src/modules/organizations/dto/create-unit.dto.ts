import {
  IsString,
  IsOptional,
  IsUUID,
  IsInt,
  IsBoolean,
  MinLength,
  MaxLength,
  Matches,
  Min,
} from 'class-validator';

export class CreateUnitDto {
  @IsString()
  @MinLength(2)
  @MaxLength(100)
  @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, {
    message: 'Имя может содержать только строчные латинские буквы, цифры и дефисы',
  })
  name: string;

  @IsString()
  @MinLength(1)
  @MaxLength(200)
  displayName: string;

  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  /**
   * Родительский узел. NULL — корень (компания).
   * Для дочерних узлов — обязательно указать.
   */
  @IsOptional()
  @IsUUID()
  parentId?: string;

  @IsUUID()
  typeId: string;

  @IsOptional()
  @IsInt()
  @Min(0)
  position?: number;

  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}