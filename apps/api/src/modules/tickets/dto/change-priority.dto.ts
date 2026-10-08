import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class ChangePriorityDto {
  @ApiProperty({ description: 'ID нового приоритета (TicketPriority.id)' })
  @IsUUID()
  priorityId: string;
}
