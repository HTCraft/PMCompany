import { ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsOptional,
  IsString,
  IsUUID,
} from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export enum TicketScope {
  MY = 'my',
  ASSIGNED = 'assigned',
  ALL = 'all',
}

export class QueryTicketsDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    enum: TicketScope,
    default: TicketScope.MY,
    description: 'Область видимости заявок',
  })
  @IsEnum(TicketScope)
  @IsOptional()
  scope?: TicketScope = TicketScope.MY;

  @ApiPropertyOptional({ description: 'ID приоритета' })
  @IsUUID()
  @IsOptional()
  priorityId?: string;

  @ApiPropertyOptional({ description: 'ID категории' })
  @IsUUID()
  @IsOptional()
  categoryId?: string;

  @ApiPropertyOptional({ description: 'ID исполнителя' })
  @IsUUID()
  @IsOptional()
  assigneeId?: string;

  @ApiPropertyOptional({ description: 'Только неназначенные заявки' })
  @Type(() => Boolean)
  @IsBoolean()
  @IsOptional()
  unassigned?: boolean;

  @ApiPropertyOptional({ description: 'ID статуса' })
  @IsUUID()
  @IsOptional()
  statusId?: string;

  @ApiPropertyOptional({ description: 'Машинное имя статуса (напр. new, in_progress)' })
  @IsString()
  @IsOptional()
  statusName?: string;

  @ApiPropertyOptional({ description: 'Только незакрытые заявки' })
  @Type(() => Boolean)
  @IsBoolean()
  @IsOptional()
  openOnly?: boolean;

  @ApiPropertyOptional({ description: 'Только просроченные по решению' })
  @Type(() => Boolean)
  @IsBoolean()
  @IsOptional()
  overdueOnly?: boolean;
}
