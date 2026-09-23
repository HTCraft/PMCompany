import { IsOptional, IsInt, Min, Max, IsString } from 'class-validator';
import { Type } from 'class-transformer';

export class QueryMessagesDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 50;

  /**
   * ID сообщения, до которого нужно загрузить историю (для «подгрузки вверх»).
   * Если указан, возвращаются сообщения старше указанного.
   */
  @IsOptional()
  @IsString()
  beforeId?: string;
}