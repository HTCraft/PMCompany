import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';

export class UpdateMessageDto {
  @ApiProperty()
  @IsString()
  @Length(1, 5000)
  content: string;
}
