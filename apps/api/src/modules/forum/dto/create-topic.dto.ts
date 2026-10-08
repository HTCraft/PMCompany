import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength, MaxLength } from 'class-validator';

export class CreateTopicDto {
  @ApiProperty({
    description: 'Заголовок темы',
    example: 'Как настроить VPN на Windows 11?',
    minLength: 1,
    maxLength: 200,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;

  @ApiProperty({
    description: 'Первое сообщение темы (поддерживает Markdown)',
    example: '# Проблема\n\nНе могу подключиться к корпоративному VPN.\n\n- Пробовал стандартные настройки\n- Перезагружал роутер',
    minLength: 1,
    maxLength: 50000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  content: string;
}
