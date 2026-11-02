import { IsInt, IsUUID } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class MoveTaskDto {
  @ApiProperty()
  @IsUUID()
  toColumnId!: string;

  @ApiProperty()
  @IsInt()
  newOrder!: number;
}