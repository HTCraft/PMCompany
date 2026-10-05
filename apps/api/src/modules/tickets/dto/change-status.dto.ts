import { IsOptional, IsUUID, IsString, MaxLength } from 'class-validator';

export class ChangeStatusDto {
  @IsUUID()
  statusId: string;

  /**
   * Опциональный комментарий, который будет добавлен при смене статуса.
   * Виден автору заявки.
   */
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}