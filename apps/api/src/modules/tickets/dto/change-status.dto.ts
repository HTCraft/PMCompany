import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, IsUUID, MaxLength } from 'class-validator';

export class ChangeStatusDto {
  @ApiProperty({ description: 'ID нового статуса (TicketStatus.id)' })
  @IsUUID()
  statusId: string;

  @ApiPropertyOptional({
    description: 'Необязательный комментарий, будет добавлен отдельной записью',
  })
  @IsString()
  @MaxLength(1000)
  @IsOptional()
  comment?: string;
}
