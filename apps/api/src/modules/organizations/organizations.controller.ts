import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { OrganizationsService } from './organizations.service';
import { RbacService } from '../rbac/rbac.service';
import { CreateUnitTypeDto } from './dto/create-unit-type.dto';
import { UpdateUnitTypeDto } from './dto/update-unit-type.dto';
import { CreateMemberRoleDto } from './dto/create-member-role.dto';
import { UpdateMemberRoleDto } from './dto/update-member-role.dto';
import { CreateUnitDto } from './dto/create-unit.dto';
import { UpdateUnitDto } from './dto/update-unit.dto';
import { MoveUnitDto } from './dto/move-unit.dto';
import { AddMemberDto } from './dto/add-member.dto';
import { UpdateUnitMemberDto } from './dto/update-unit-member.dto';
import { QueryUnitsDto } from './dto/query-units.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Organizations')
@ApiBearerAuth()
@Controller('organizations')
export class OrganizationsController {
  constructor(
    private readonly organizations: OrganizationsService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Справочник: типы подразделений
  // ============================================================

  @Get('types')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findAllUnitTypes(@Query('includeInactive') includeInactive?: string) {
    return this.organizations.findAllUnitTypes(includeInactive === 'true');
  }

  @Get('types/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findUnitTypeById(@Param('id') id: string) {
    return this.organizations.findUnitTypeById(id);
  }

  @Post('types')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.types.manage')
  createUnitType(@Body() dto: CreateUnitTypeDto) {
    return this.organizations.createUnitType(dto);
  }

  @Patch('types/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.types.manage')
  updateUnitType(@Param('id') id: string, @Body() dto: UpdateUnitTypeDto) {
    return this.organizations.updateUnitType(id, dto);
  }

  @Delete('types/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.types.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUnitType(@Param('id') id: string) {
    await this.organizations.deleteUnitType(id);
  }

  // ============================================================
  // Справочник: роли в подразделениях
  // ============================================================

  @Get('member-roles')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findAllMemberRoles(@Query('includeInactive') includeInactive?: string) {
    return this.organizations.findAllMemberRoles(includeInactive === 'true');
  }

  @Get('member-roles/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findMemberRoleById(@Param('id') id: string) {
    return this.organizations.findMemberRoleById(id);
  }

  @Post('member-roles')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.roles.manage')
  createMemberRole(@Body() dto: CreateMemberRoleDto) {
    return this.organizations.createMemberRole(dto);
  }

  @Patch('member-roles/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.roles.manage')
  updateMemberRole(
    @Param('id') id: string,
    @Body() dto: UpdateMemberRoleDto,
  ) {
    return this.organizations.updateMemberRole(id, dto);
  }

  @Delete('member-roles/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.roles.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMemberRole(@Param('id') id: string) {
    await this.organizations.deleteMemberRole(id);
  }

  // ============================================================
  // Компании и дерево
  // ============================================================

  @Get('companies')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  async findCompanies(@CurrentUser('sub') userId: string) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.organizations.findCompanies(userId, permissions);
  }

  @Get('companies/:id/tree')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findTree(@Param('id') id: string) {
    return this.organizations.findTree(id);
  }

  @Get('units/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findUnitById(@Param('id') id: string) {
    return this.organizations.findById(id);
  }

  @Get('units/:id/descendants')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findDescendants(@Param('id') id: string) {
    return this.organizations.findDescendants(id);
  }

  @Get('units/:id/ancestors')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findAncestors(@Param('id') id: string) {
    return this.organizations.findAncestors(id);
  }

  // ============================================================
  // CRUD узлов
  // ============================================================

  @Post('units')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.create')
  async createUnit(
    @Body() dto: CreateUnitDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.organizations.createUnit(dto, userId, permissions);
  }

  @Patch('units/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.update')
  async updateUnit(
    @Param('id') id: string,
    @Body() dto: UpdateUnitDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.organizations.updateUnit(id, dto, permissions);
  }

  @Patch('units/:id/move')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.move')
  async moveUnit(
    @Param('id') id: string,
    @Body() dto: MoveUnitDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.organizations.moveUnit(id, dto, permissions);
  }

  @Delete('units/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.delete')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteUnit(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    await this.organizations.deleteUnit(id, permissions);
  }

  // ============================================================
  // Участники
  // ============================================================

  @Get('units/:id/members')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  findMembers(@Param('id') id: string) {
    return this.organizations.findMembers(id);
  }

  @Post('units/:id/members')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.member.manage')
  async addMember(
    @Param('id') unitId: string,
    @Body() dto: AddMemberDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.organizations.addMember(unitId, dto, userId, permissions);
  }

  @Patch('units/:id/members/:userId')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.member.manage')
  async updateUserRoleInUnit(
    @Param('id') unitId: string,
    @Param('userId') targetUserId: string,
    @Body() dto: UpdateUnitMemberDto,
    @CurrentUser('sub') currentUserId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(currentUserId);
    return this.organizations.updateUserRoleInUnit(
      unitId,
      targetUserId,
      dto,
      currentUserId,
      permissions,
    );
  }

  @Delete('units/:id/members/:userId')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.member.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeMember(
    @Param('id') unitId: string,
    @Param('userId') targetUserId: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(currentUserId);
    await this.organizations.removeMember(
      unitId,
      targetUserId,
      currentUserId,
      permissions,
    );
  }

  // ============================================================
  // Мои подразделения
  // ============================================================

  @Get('my')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.view')
  getMyUnits(@CurrentUser('sub') userId: string) {
    return this.organizations.getUserUnits(userId);
  }

  @Get('users/:userId/units')
  @UseGuards(PermissionsGuard)
  @Permissions('organizations.member.manage')
  getUserUnits(
    @Param('userId') targetUserId: string,
    @CurrentUser('sub') currentUserId: string,
  ) {
    // Здесь можно добавить проверку, что HR смотрит только свою компанию
    return this.organizations.getUserUnits(targetUserId);
  }
}
