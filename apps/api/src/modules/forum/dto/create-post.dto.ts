import { ApiProperty } from '@nestjs/swagger';
import { IsString, MinLength, MaxLength } from 'class-validator';

export class CreatePostDto {
  @ApiProperty({
    description: 'Содержимое поста (поддерживает Markdown)',
    example: 'Попробуйте установить сертификат вручную. Инструкция [здесь](https://example.com).',
    minLength: 1,
    maxLength: 50000,
  })
  @IsString()
  @MinLength(1)
  @MaxLength(50000)
  content: string;
}
