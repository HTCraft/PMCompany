import { IsUUID, IsOptional, IsEnum } from 'class-validator';
import { ChatMemberRole } from '@prisma/client';

export class AddRoomMemberDto {
  @IsUUID()
  userId: string;

  @IsOptional()
  @IsEnum(ChatMemberRole)
  role?: ChatMemberRole;
}