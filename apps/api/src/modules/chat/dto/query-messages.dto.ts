import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../../../common/dto/pagination-query.dto';

export class QueryMessagesDto extends PaginationQueryDto {
  @ApiPropertyOptional({
    description: 'Курсор: вернуть сообщения, созданные раньше указанного ID',
  })
  @IsUUID()
  @IsOptional()
  beforeId?: string;
}
