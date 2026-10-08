import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class AddMemberDto {
  @ApiProperty({ description: 'ID пользователя' })
  @IsUUID()
  userId: string;

  @ApiProperty({ description: 'ID роли в подразделении' })
  @IsUUID()
  roleId: string;
}
