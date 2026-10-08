import { ApiProperty } from '@nestjs/swagger';
import { IsString, IsUUID, Length, MaxLength } from 'class-validator';

export class CreateTicketDto {
  @ApiProperty({ example: 'Не работает принтер в бухгалтерии' })
  @IsString()
  @Length(3, 200)
  title: string;

  @ApiProperty({ example: 'Подробное описание проблемы…' })
  @IsString()
  @Length(10, 10000)
  description: string;

  @ApiProperty({ description: 'ID категории (TicketCategory.id)' })
  @IsUUID()
  categoryId: string;

  @ApiProperty({ description: 'ID приоритета (TicketPriority.id)' })
  @IsUUID()
  priorityId: string;
}
