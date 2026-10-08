import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, IsUUID, Length } from 'class-validator';

export class CreateRoomDto {
  @ApiProperty({ example: 'general-chat' })
  @IsString()
  @Length(2, 100)
  name: string;

  @ApiProperty({ example: 'Общий чат' })
  @IsString()
  @Length(2, 100)
  displayName: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  description?: string;

  @ApiPropertyOptional({
    description: 'ID группы пользователей. Комната будет привязана к группе',
  })
  @IsUUID()
  @IsOptional()
  groupId?: string;

  @ApiPropertyOptional({ default: true })
  @IsBoolean()
  @IsOptional()
  isActive?: boolean;
}
