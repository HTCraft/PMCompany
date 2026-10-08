import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CreateMessageDto {
  @ApiPropertyOptional({
    description:
      'Текст сообщения. Может отсутствовать, если есть вложения (вложения обрабатываются контроллером)',
  })
  @IsString()
  @MaxLength(5000)
  @IsOptional()
  content?: string;
}
