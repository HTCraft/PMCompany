import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID, ValidateIf } from 'class-validator';

export class AssignTicketDto {
  @ApiPropertyOptional({
    description: 'ID исполнителя. null — снять исполнителя',
    nullable: true,
  })
  @ValidateIf((_, v) => v !== null && v !== undefined)
  @IsUUID()
  @IsOptional()
  assigneeId?: string | null;
}
