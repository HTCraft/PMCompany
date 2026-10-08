import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ChatMemberRole } from '@prisma/client';
import { IsEnum, IsOptional, IsUUID } from 'class-validator';

export class AddRoomMemberDto {
  @ApiProperty()
  @IsUUID()
  userId: string;

  @ApiPropertyOptional({
    enum: ChatMemberRole,
    default: ChatMemberRole.MEMBER,
  })
  @IsEnum(ChatMemberRole)
  @IsOptional()
  role?: ChatMemberRole;
}
