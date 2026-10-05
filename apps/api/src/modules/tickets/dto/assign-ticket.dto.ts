import { IsOptional, IsUUID } from 'class-validator';

export class AssignTicketDto {
  /**
   * ID пользователя, на которого назначается заявка.
   * null — снять назначение.
   */
  @IsOptional()
  @IsUUID()
  assigneeId?: string | null;
}