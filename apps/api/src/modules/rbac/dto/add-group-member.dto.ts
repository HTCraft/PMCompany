import { IsEnum, IsOptional, IsString } from 'class-validator';
import { GroupMemberRole } from '@prisma/client';

export class AddGroupMemberDto {
  @IsString()
  userId: string;

  @IsOptional()
  @IsEnum(GroupMemberRole)
  role?: GroupMemberRole;
}
