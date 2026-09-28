import { IsUUID } from 'class-validator';

export class UpdateUnitMemberDto {
  @IsUUID()
  roleId: string;
}