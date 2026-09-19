import {
  Injectable,
  NotFoundException,
  ForbiddenException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class RbacService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Возвращает плоский список имён прав пользователя.
   * Используется в PermissionsGuard и на фронтенде для скрытия UI-элементов.
   */
  async getUserPermissions(userId: string): Promise<string[]> {
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      include: {
        role: {
          include: {
            permissions: {
              include: { permission: true },
            },
          },
        },
      },
    });

    const permissionSet = new Set<string>();
    for (const ur of userRoles) {
      for (const rp of ur.role.permissions) {
        permissionSet.add(rp.permission.name);
      }
    }
    return Array.from(permissionSet);
  }

  /**
   * Возвращает список имён ролей пользователя.
   */
  async getUserRoles(userId: string): Promise<string[]> {
    const userRoles = await this.prisma.userRole.findMany({
      where: { userId },
      include: { role: true },
    });
    return userRoles.map((ur) => ur.role.name);
  }

  /**
   * Проверка одного права. Используется в PermissionsGuard.
   */
  async hasPermission(userId: string, permission: string): Promise<boolean> {
    const permissions = await this.getUserPermissions(userId);
    return permissions.includes(permission);
  }

  /**
   * Проверка любого из списка прав (логика OR).
   */
  async hasAnyPermission(
    userId: string,
    permissions: string[],
  ): Promise<boolean> {
    const userPermissions = await this.getUserPermissions(userId);
    return permissions.some((p) => userPermissions.includes(p));
  }

  /**
   * Проверка всех прав из списка (логика AND).
   */
  async hasAllPermissions(
    userId: string,
    permissions: string[],
  ): Promise<boolean> {
    const userPermissions = await this.getUserPermissions(userId);
    return permissions.every((p) => userPermissions.includes(p));
  }

  /**
   * Проверка членства в группе. Критично для чата.
   */
  async isGroupMember(userId: string, groupId: string): Promise<boolean> {
    const member = await this.prisma.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    return member !== null;
  }

  /**
   * Возвращает список groupId, в которых состоит пользователь.
   * Используется для подписки на Socket.io-комнаты при подключении.
   */
  async getUserGroupIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.groupMember.findMany({
      where: { userId },
      select: { groupId: true },
    });
    return memberships.map((m) => m.groupId);
  }

  /**
   * Возвращает роль пользователя внутри группы.
   * Пригодится в чате для проверки прав модератора.
   */
  async getGroupMemberRole(
    userId: string,
    groupId: string,
  ): Promise<'MEMBER' | 'MODERATOR' | 'OWNER' | null> {
    const member = await this.prisma.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId } },
    });
    return member?.role ?? null;
  }

  /**
   * Назначить пользователю роль. Идемпотентно.
   */
  async assignRole(userId: string, roleName: string): Promise<void> {
    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });
    if (!role) {
      throw new NotFoundException(`Роль "${roleName}" не найдена`);
    }

    await this.prisma.userRole.upsert({
      where: { userId_roleId: { userId, roleId: role.id } },
      create: { userId, roleId: role.id },
      update: {},
    });
  }

  /**
   * Снять роль с пользователя.
   */
  async revokeRole(userId: string, roleName: string): Promise<void> {
    const role = await this.prisma.role.findUnique({
      where: { name: roleName },
    });
    if (!role) {
      throw new NotFoundException(`Роль "${roleName}" не найдена`);
    }

    await this.prisma.userRole.deleteMany({
      where: { userId, roleId: role.id },
    });
  }

  /**
   * Добавить пользователя в группу.
   */
  async addToGroup(
    userId: string,
    groupName: string,
    role: 'MEMBER' | 'MODERATOR' | 'OWNER' = 'MEMBER',
  ): Promise<void> {
    const group = await this.prisma.group.findUnique({
      where: { name: groupName },
    });
    if (!group) {
      throw new NotFoundException(`Группа "${groupName}" не найдена`);
    }

    await this.prisma.groupMember.upsert({
      where: { userId_groupId: { userId, groupId: group.id } },
      create: { userId, groupId: group.id, role },
      update: { role },
    });
  }

  /**
   * Убрать пользователя из группы.
   */
  async removeFromGroup(userId: string, groupName: string): Promise<void> {
    const group = await this.prisma.group.findUnique({
      where: { name: groupName },
    });
    if (!group) {
      throw new NotFoundException(`Группа "${groupName}" не найдена`);
    }

    await this.prisma.groupMember.deleteMany({
      where: { userId, groupId: group.id },
    });
  }

    // ============================================================
  // CRUD: Роли
  // ============================================================

  async findAllRoles() {
    return this.prisma.role.findMany({
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
      orderBy: { name: 'asc' },
    });
  }

  async findRoleByName(name: string) {
    const role = await this.prisma.role.findUnique({
      where: { name },
      include: {
        permissions: { include: { permission: true } },
        _count: { select: { users: true } },
      },
    });
    if (!role) {
      throw new NotFoundException(`Роль "${name}" не найдена`);
    }
    return role;
  }

  async createRole(data: {
    name: string;
    displayName: string;
    description?: string;
    isSystem?: boolean;
  }) {
    return this.prisma.role.create({ data });
  }

  async updateRole(
    name: string,
    data: {
      displayName?: string;
      description?: string;
      isSystem?: boolean;
    },
  ) {
    await this.findRoleByName(name);
    return this.prisma.role.update({ where: { name }, data });
  }

  async deleteRole(name: string) {
    const role = await this.findRoleByName(name);
    if (role.isSystem) {
      throw new ForbiddenException(
        `Системную роль "${name}" нельзя удалить`,
      );
    }
    return this.prisma.role.delete({ where: { name } });
  }

  async setRolePermissions(name: string, permissionNames: string[]) {
    const role = await this.findRoleByName(name);

    const permissions = await this.prisma.permission.findMany({
      where: { name: { in: permissionNames } },
    });

    if (permissions.length !== permissionNames.length) {
      const found = permissions.map((p) => p.name);
      const missing = permissionNames.filter((p) => !found.includes(p));
      throw new NotFoundException(
        `Права не найдены: ${missing.join(', ')}`,
      );
    }

    await this.prisma.$transaction([
      this.prisma.rolePermission.deleteMany({ where: { roleId: role.id } }),
      this.prisma.rolePermission.createMany({
        data: permissions.map((p) => ({
          roleId: role.id,
          permissionId: p.id,
        })),
      }),
    ]);

    return this.findRoleByName(name);
  }

  // ============================================================
  // CRUD: Права
  // ============================================================

  async findAllPermissions() {
    return this.prisma.permission.findMany({
      orderBy: { name: 'asc' },
    });
  }

  async findPermissionByName(name: string) {
    const permission = await this.prisma.permission.findUnique({
      where: { name },
    });
    if (!permission) {
      throw new NotFoundException(`Право "${name}" не найдено`);
    }
    return permission;
  }

  async createPermission(data: {
    name: string;
    displayName: string;
    description?: string;
  }) {
    return this.prisma.permission.create({ data });
  }

  async updatePermission(
    name: string,
    data: { displayName?: string; description?: string },
  ) {
    await this.findPermissionByName(name);
    return this.prisma.permission.update({ where: { name }, data });
  }

  async deletePermission(name: string) {
    await this.findPermissionByName(name);
    return this.prisma.permission.delete({ where: { name } });
  }

  // ============================================================
  // CRUD: Группы
  // ============================================================

  async findAllGroups() {
    return this.prisma.group.findMany({
      include: { _count: { select: { members: true } } },
      orderBy: { name: 'asc' },
    });
  }

  async findGroupByName(name: string) {
    const group = await this.prisma.group.findUnique({
      where: { name },
      include: {
        members: {
          include: {
            user: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
              },
            },
          },
        },
        _count: { select: { members: true } },
      },
    });
    if (!group) {
      throw new NotFoundException(`Группа "${name}" не найдена`);
    }
    return group;
  }

  async createGroup(data: {
    name: string;
    displayName: string;
    description?: string;
    isSystem?: boolean;
  }) {
    return this.prisma.group.create({ data });
  }

  async updateGroup(
    name: string,
    data: { displayName?: string; description?: string },
  ) {
    await this.findGroupByName(name);
    return this.prisma.group.update({ where: { name }, data });
  }

  async deleteGroup(name: string) {
    const group = await this.findGroupByName(name);
    if (group.isSystem) {
      throw new ForbiddenException(
        `Системную группу "${name}" нельзя удалить`,
      );
    }
    return this.prisma.group.delete({ where: { name } });
  }
}
