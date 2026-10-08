import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Length } from 'class-validator';

export class CreateCommentDto {
  @ApiProperty()
  @IsString()
  @Length(1, 10000)
  content: string;

  @ApiPropertyOptional({
    default: false,
    description: 'Внутренний комментарий — виден только SUPPORT/админам',
  })
  @IsBoolean()
  @IsOptional()
  isInternal?: boolean;
}
