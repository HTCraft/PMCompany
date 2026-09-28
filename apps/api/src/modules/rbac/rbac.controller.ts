import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  Body,
  Param,
  ConflictException,
  NotFoundException,
  UseGuards,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { RbacService } from './rbac.service';
import { CreateRoleDto } from './dto/create-role.dto';
import { UpdateRoleDto } from './dto/update-role.dto';
import { CreatePermissionDto } from './dto/create-permission.dto';
import { UpdatePermissionDto } from './dto/update-permission.dto';
import { CreateGroupDto } from './dto/create-group.dto';
import { UpdateGroupDto } from './dto/update-group.dto';
import { SetRolePermissionsDto } from './dto/set-role-permissions.dto';
import { AddGroupMemberDto } from './dto/add-group-member.dto';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { isPrismaError } from '../../common/utils/prisma-error.util';
import { AssignRoleDto } from './dto/assign-role.dto';

@ApiTags('RBAC')
@ApiBearerAuth()
@Controller('rbac')
@UseGuards(PermissionsGuard)
export class RbacController {
  constructor(private readonly rbac: RbacService) {}

  // ============================================================
  // Роли
  // ============================================================

  @Get('roles')
  @Permissions('rbac.role.view')
  findAllRoles() {
    return this.rbac.findAllRoles();
  }

  @Get('roles/:name')
  @Permissions('rbac.role.view')
  findRole(@Param('name') name: string) {
    return this.rbac.findRoleByName(name);
  }

  @Post('roles')
  @Permissions('rbac.role.create')
  async createRole(@Body() dto: CreateRoleDto) {
    try {
      return await this.rbac.createRole(dto);
    } catch (e) {
      if (isPrismaError(e, 'P2002')) {
        throw new ConflictException(`Роль "${dto.name}" уже существует`);
      }
      throw e;
    }
  }

  @Patch('roles/:name')
  @Permissions('rbac.role.update')
  updateRole(@Param('name') name: string, @Body() dto: UpdateRoleDto) {
    return this.rbac.updateRole(name, dto);
  }

  @Delete('roles/:name')
  @Permissions('rbac.role.delete')
  async deleteRole(@Param('name') name: string) {
    try {
      return await this.rbac.deleteRole(name);
    } catch (e) {
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException(
          `Нельзя удалить роль "${name}": она назначена пользователям`,
        );
      }
      throw e;
    }
  }

  @Patch('roles/:name/permissions')
  @Permissions('rbac.role.update')
  setRolePermissions(
    @Param('name') name: string,
    @Body() dto: SetRolePermissionsDto,
  ) {
    return this.rbac.setRolePermissions(name, dto.permissionNames);
  }

  // ============================================================
  // Права
  // ============================================================

  @Get('permissions')
  @Permissions('rbac.permission.view')
  findAllPermissions() {
    return this.rbac.findAllPermissions();
  }

  @Post('permissions')
  @Permissions('rbac.permission.create')
  async createPermission(@Body() dto: CreatePermissionDto) {
    try {
      return await this.rbac.createPermission(dto);
    } catch (e) {
      if (isPrismaError(e, 'P2002')) {
        throw new ConflictException(`Право "${dto.name}" уже существует`);
      }
      throw e;
    }
  }

  @Patch('permissions/:name')
  @Permissions('rbac.permission.update')
  updatePermission(
    @Param('name') name: string,
    @Body() dto: UpdatePermissionDto,
  ) {
    return this.rbac.updatePermission(name, dto);
  }

  @Delete('permissions/:name')
  @Permissions('rbac.permission.delete')
  async deletePermission(@Param('name') name: string) {
    try {
      return await this.rbac.deletePermission(name);
    } catch (e) {
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException(
          `Нельзя удалить право "${name}": оно используется ролями`,
        );
      }
      throw e;
    }
  }

  // ============================================================
  // Группы
  // ============================================================

  @Get('groups')
  @Permissions('rbac.group.view')
  findAllGroups() {
    return this.rbac.findAllGroups();
  }

  @Get('groups/:name')
  @Permissions('rbac.group.view')
  findGroup(@Param('name') name: string) {
    return this.rbac.findGroupByName(name);
  }

  @Post('groups')
  @Permissions('rbac.group.create')
  async createGroup(@Body() dto: CreateGroupDto) {
    try {
      return await this.rbac.createGroup(dto);
    } catch (e) {
      if (isPrismaError(e, 'P2002')) {
        throw new ConflictException(`Группа "${dto.name}" уже существует`);
      }
      throw e;
    }
  }

  @Patch('groups/:name')
  @Permissions('rbac.group.update')
  updateGroup(@Param('name') name: string, @Body() dto: UpdateGroupDto) {
    return this.rbac.updateGroup(name, dto);
  }

  @Delete('groups/:name')
  @Permissions('rbac.group.delete')
  async deleteGroup(@Param('name') name: string) {
    try {
      return await this.rbac.deleteGroup(name);
    } catch (e) {
      if (isPrismaError(e, 'P2003')) {
        throw new ConflictException(
          `Нельзя удалить группу "${name}": в ней есть участники`,
        );
      }
      throw e;
    }
  }

  @Post('groups/:name/members')
  @Permissions('rbac.group.member.manage')
  addGroupMember(
    @Param('name') name: string,
    @Body() dto: AddGroupMemberDto,
  ) {
    return this.rbac.addToGroup(dto.userId, name, dto.role);
  }

  @Delete('groups/:name/members/:userId')
  @Permissions('rbac.group.member.manage')
  removeGroupMember(
    @Param('name') name: string,
    @Param('userId') userId: string,
  ) {
    return this.rbac.removeFromGroup(userId, name);
  }

    // ============================================================
  // Роли пользователей
  // ============================================================

  @ApiBearerAuth()
  @Get('users/:userId/roles')
  @UseGuards(PermissionsGuard)
  @Permissions('rbac.user.role.manage')
  async getUserRoles(@Param('userId') userId: string) {
    const roles = await this.rbac.getUserRoles(userId);
    return { roles };
  }

  @ApiBearerAuth()
  @Post('users/:userId/roles')
  @UseGuards(PermissionsGuard)
  @Permissions('rbac.user.role.manage')
  async assignRole(
    @Param('userId') userId: string,
    @Body() dto: AssignRoleDto,
  ) {
    try {
      await this.rbac.assignRole(userId, dto.roleName);
      return { ok: true };
    } catch (e) {
      if (e instanceof NotFoundException) {
        throw e;
      }
      throw e;
    }
  }

  @ApiBearerAuth()
  @Delete('users/:userId/roles/:roleName')
  @UseGuards(PermissionsGuard)
  @Permissions('rbac.user.role.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async revokeRole(
    @Param('userId') userId: string,
    @Param('roleName') roleName: string,
  ) {
    await this.rbac.revokeRole(userId, roleName);
  }
}
