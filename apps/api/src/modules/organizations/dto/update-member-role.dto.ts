import { PartialType } from '@nestjs/swagger';
import { CreateMemberRoleDto } from './create-member-role.dto';

export class UpdateMemberRoleDto extends PartialType(CreateMemberRoleDto) {}