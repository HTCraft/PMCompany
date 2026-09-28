import { IsUUID, IsOptional } from 'class-validator';

export class MoveUnitDto {
  /**
   * Новый родительский узел.
   * NULL — сделать корнем (только для админа, если узел ещё не корень).
   */
  @IsOptional()
  @IsUUID()
  parentId?: string | null;
}