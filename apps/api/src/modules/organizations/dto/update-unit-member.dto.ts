import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class UpdateUnitMemberDto {
  @ApiProperty({ description: 'Новый ID роли' })
  @IsUUID()
  roleId: string;
}
