import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ForbiddenException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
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

@Injectable()
export class OrganizationsService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================
  // Справочник: типы подразделений
  // ============================================================

  async findAllUnitTypes(includeInactive = false) {
    return this.prisma.organizationUnitType.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: { _count: { select: { units: true } } },
    });
  }

  async findUnitTypeById(id: string) {
    const type = await this.prisma.organizationUnitType.findUnique({
      where: { id },
      include: { _count: { select: { units: true } } },
    });
    if (!type) {
      throw new NotFoundException('Тип подразделения не найден');
    }
    return type;
  }

  async createUnitType(dto: CreateUnitTypeDto) {
    const existing = await this.prisma.organizationUnitType.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Тип "${dto.name}" уже существует`);
    }

    return this.prisma.organizationUnitType.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        defaultLevel: dto.defaultLevel ?? null,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
        isSystem: false,
      },
    });
  }

  async updateUnitType(id: string, dto: UpdateUnitTypeDto) {
    await this.findUnitTypeById(id);

    return this.prisma.organizationUnitType.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.defaultLevel !== undefined && { defaultLevel: dto.defaultLevel }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteUnitType(id: string) {
    const type = await this.findUnitTypeById(id);

    if (type.isSystem) {
      throw new ForbiddenException('Системный тип нельзя удалить');
    }
    if (type._count.units > 0) {
      throw new ForbiddenException(
        `Нельзя удалить тип: используется в ${type._count.units} подразделениях`,
      );
    }

    await this.prisma.organizationUnitType.delete({ where: { id } });
  }

  // ============================================================
  // Справочник: роли в подразделениях
  // ============================================================

  async findAllMemberRoles(includeInactive = false) {
    return this.prisma.organizationMemberRole.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: { _count: { select: { members: true } } },
    });
  }

  async findMemberRoleById(id: string) {
    const role = await this.prisma.organizationMemberRole.findUnique({
      where: { id },
      include: { _count: { select: { members: true } } },
    });
    if (!role) {
      throw new NotFoundException('Роль не найдена');
    }
    return role;
  }

  async createMemberRole(dto: CreateMemberRoleDto) {
    const existing = await this.prisma.organizationMemberRole.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Роль "${dto.name}" уже существует`);
    }

    return this.prisma.organizationMemberRole.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
        isSystem: false,
      },
    });
  }

  async updateMemberRole(id: string, dto: UpdateMemberRoleDto) {
    await this.findMemberRoleById(id);

    return this.prisma.organizationMemberRole.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteMemberRole(id: string) {
    const role = await this.findMemberRoleById(id);

    if (role.isSystem) {
      throw new ForbiddenException('Системную роль нельзя удалить');
    }
    if (role._count.members > 0) {
      throw new ForbiddenException(
        `Нельзя удалить роль: назначена ${role._count.members} пользователям`,
      );
    }

    await this.prisma.organizationMemberRole.delete({ where: { id } });
  }

  // ============================================================
  // Чтение дерева
  // ============================================================

  /**
   * Возвращает список корневых узлов (компаний).
   * Для админа — все; для HR — только те компании, где он может управлять.
   */
  async findCompanies(userId: string, permissions: string[]): Promise<any[]> {
    const canViewAll = permissions.includes('organizations.update');
    const canManageAll = permissions.includes('organizations.create');

    if (canManageAll || canViewAll) {
      // Админ — все компании
      return this.prisma.organizationUnit.findMany({
        where: { parentId: null },
        orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
        include: {
          type: true,
          _count: { select: { children: true, members: true } },
        },
      });
    }

    // HR — только те компании, где он состоит в каком-либо узле с ролью admin
    const memberships = await this.prisma.userOrganizationUnit.findMany({
      where: {
        userId,
        role: { name: 'admin' },
      },
      select: { unit: { select: { companyId: true } } },
    });

    const companyIds = Array.from(
      new Set(memberships.map((m) => m.unit.companyId)),
    );

    return this.prisma.organizationUnit.findMany({
      where: { id: { in: companyIds } },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: {
        type: true,
        _count: { select: { children: true, members: true } },
      },
    });
  }

  /**
   * Возвращает всё дерево компании рекурсивно.
   */
  async findTree(companyId: string) {
    const company = await this.prisma.organizationUnit.findUnique({
      where: { id: companyId },
      include: { type: true },
    });
    if (!company) {
      throw new NotFoundException('Компания не найдена');
    }

    const allUnits = await this.prisma.organizationUnit.findMany({
      where: { companyId },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: {
        type: true,
        _count: { select: { children: true, members: true } },
      },
    });

    return this.buildTree(allUnits, companyId);
  }

  /**
   * Рекурсивно строит дерево из плоского списка.
   */
  private buildTree(units: any[], rootId: string): any {
    const map = new Map<string, any>();
    for (const u of units) {
      map.set(u.id, { ...u, children: [] });
    }

    let root: any = null;
    for (const u of units) {
      const node = map.get(u.id);
      if (u.id === rootId) {
        root = node;
      } else if (u.parentId && map.has(u.parentId)) {
        map.get(u.parentId).children.push(node);
      }
    }

    return root;
  }

  /**
   * Возвращает узел с прямыми детьми, типом и сотрудниками.
   */
  async findById(id: string) {
    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id },
      include: {
        type: true,
        parent: { select: { id: true, displayName: true } },
        children: {
          orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
          include: { type: true, _count: { select: { members: true } } },
        },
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
            role: true,
          },
        },
      },
    });

    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    return unit;
  }

  /**
   * Возвращает всех потомков узла (рекурсивно).
   * Использует companyId для ограничения области поиска.
   */
  async findDescendants(id: string): Promise<any[]> {
    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id },
      select: { id: true, companyId: true, level: true },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    // Рекурсивный CTE через raw query — быстрее, чем N+1 запросов
    const descendants = await this.prisma.$queryRaw<
      Array<{
        id: string;
        displayName: string;
        level: number;
        parentId: string | null;
      }>
    >`
      WITH RECURSIVE tree AS (
        SELECT id, display_name AS "displayName", level, parent_id AS "parentId"
        FROM organization_units
        WHERE parent_id = ${id}::uuid
        UNION ALL
        SELECT ou.id, ou.display_name, ou.level, ou.parent_id
        FROM organization_units ou
        INNER JOIN tree t ON ou.parent_id = t.id
      )
      SELECT * FROM tree ORDER BY level, "displayName"
    `;

    return descendants;
  }

  /**
   * Возвращает цепочку родителей (для breadcrumbs).
   * От корня к узлу.
   */
  async findAncestors(id: string): Promise<any[]> {
    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id },
      select: { id: true },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    const ancestors = await this.prisma.$queryRaw<
      Array<{
        id: string;
        displayName: string;
        level: number;
      }>
    >`
      WITH RECURSIVE chain AS (
        SELECT id, display_name AS "displayName", level, parent_id
        FROM organization_units
        WHERE id = ${id}::uuid
        UNION ALL
        SELECT ou.id, ou.display_name, ou.level, ou.parent_id
        FROM organization_units ou
        INNER JOIN chain c ON ou.id = c.parent_id
      )
      SELECT id, "displayName", level FROM chain ORDER BY level ASC
    `;

    return ancestors;
  }

  /**
   * Возвращает подразделения, в которых состоит пользователь.
   */
  async getUserUnits(userId: string) {
    return this.prisma.userOrganizationUnit.findMany({
      where: { userId },
      include: {
        unit: {
          include: {
            type: true,
            company: { select: { id: true, displayName: true } },
          },
        },
        role: true,
      },
      orderBy: { joinedAt: 'asc' },
    });
  }

  /**
   * Возвращает компании, в которых HR может управлять составом.
   * Это компании, где пользователь назначен с ролью admin (в подразделении).
   */
  async getHrCompanyIds(userId: string): Promise<string[]> {
    const memberships = await this.prisma.userOrganizationUnit.findMany({
      where: {
        userId,
        role: { name: 'admin' },
      },
      select: { unit: { select: { companyId: true } } },
    });

    return Array.from(new Set(memberships.map((m) => m.unit.companyId)));
  }

   // ============================================================
  // CRUD узлов оргструктуры
  // ============================================================

  /**
   * Создаёт узел оргструктуры.
   *
   * Логика:
   * - Если parentId === null → корневой узел (компания). level = 0, companyId = id (сам себя).
   * - Если parentId указан → дочерний узел. level = parent.level + 1, companyId = parent.companyId.
   *
   * Тип проверяется на совпадение с defaultLevel (мягкое предупреждение, не ошибка).
   */
  async createUnit(dto: CreateUnitDto, userId: string, permissions: string[]) {
    // 1. Проверяем право
    if (!permissions.includes('organizations.create')) {
      throw new ForbiddenException('Недостаточно прав для создания подразделений');
    }

    // 2. Проверяем уникальность name
    const existing = await this.prisma.organizationUnit.findFirst({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(
        `Подразделение с именем "${dto.name}" уже существует`,
      );
    }

    // 3. Проверяем тип
    const type = await this.prisma.organizationUnitType.findUnique({
      where: { id: dto.typeId },
    });
    if (!type) {
      throw new NotFoundException('Тип подразделения не найден');
    }
    if (!type.isActive) {
      throw new BadRequestException('Тип подразделения неактивен');
    }

    // 4. Определяем parent / level / companyId
    let parent = null;
    let level = 0;
    let companyId: string;

    if (dto.parentId) {
      parent = await this.prisma.organizationUnit.findUnique({
        where: { id: dto.parentId },
      });
      if (!parent) {
        throw new NotFoundException('Родительское подразделение не найдено');
      }
      level = parent.level + 1;
      companyId = parent.companyId;
    } else {
      // Корневой узел — пока companyId не известен (это будет собственный id после создания)
      companyId = '';
    }

    // 5. Создаём. Для корня сначала создаём с пустым companyId, потом обновляем.
    const created = await this.prisma.organizationUnit.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        parentId: dto.parentId ?? null,
        level,
        companyId: companyId || dto.typeId, // временное значение, обновим ниже
        typeId: dto.typeId,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
      },
      include: { type: true },
    });

    // Если это корень — устанавливаем companyId = собственный id
    if (!dto.parentId) {
      return this.prisma.organizationUnit.update({
        where: { id: created.id },
        data: { companyId: created.id },
        include: { type: true },
      });
    }

    return created;
  }

  /**
   * Обновляет узел: название, описание, позицию, статус.
   * Не меняет parentId (для этого — moveUnit).
   * Не меняет typeId.
   */
  async updateUnit(
    id: string,
    dto: UpdateUnitDto,
    permissions: string[],
  ) {
    if (!permissions.includes('organizations.update')) {
      throw new ForbiddenException('Недостаточно прав');
    }

    await this.findById(id); // проверяем, что узел существует

    // Проверка уникальности name при смене
    if (dto.name !== undefined) {
      const conflict = await this.prisma.organizationUnit.findFirst({
        where: { name: dto.name, NOT: { id } },
      });
      if (conflict) {
        throw new BadRequestException(
          `Подразделение с именем "${dto.name}" уже существует`,
        );
      }
    }

    return this.prisma.organizationUnit.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
      include: { type: true },
    });
  }

  /**
   * Перемещает узел в другого родителя.
   * Меняет parentId, level и companyId (у узла и у всех потомков).
   *
   * Запрещено:
   * - Переместить узел внутрь себя или своего потомка (циклическая зависимость).
   * - Переместить узел в другую компанию (изменение companyId).
   * - Переместить корневой узел (у него нет родителя).
   */
  async moveUnit(
    id: string,
    dto: MoveUnitDto,
    permissions: string[],
  ) {
    if (!permissions.includes('organizations.move')) {
      throw new ForbiddenException('Недостаточно прав для перемещения');
    }

    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    // Корневой узел переместить нельзя
    if (unit.parentId === null && dto.parentId) {
      throw new BadRequestException(
        'Корневой узел (компанию) нельзя переместить',
      );
    }

    // Если parentId не указан — делаем корневым (только если это не компания)
    if (dto.parentId === null || dto.parentId === undefined) {
      if (unit.parentId === null) {
        // Уже корень, ничего не делаем
        return unit;
      }
      // Превратить дочерний узел в корень — не поддерживаем (нелогично)
      throw new BadRequestException(
        'Преобразование дочернего узла в корень не поддерживается',
      );
    }

    // Проверяем нового родителя
    const newParent = await this.prisma.organizationUnit.findUnique({
      where: { id: dto.parentId },
    });
    if (!newParent) {
      throw new NotFoundException('Новый родительский узел не найден');
    }

    // Проверка: новый родитель не должен быть потомком перемещаемого узла
    const descendants = await this.findDescendants(id);
    if (descendants.some((d) => d.id === dto.parentId)) {
      throw new BadRequestException(
        'Нельзя переместить узел внутрь своего потомка',
      );
    }

    // Проверка: перемещение внутри одной компании
    if (newParent.companyId !== unit.companyId) {
      throw new BadRequestException(
        'Перемещение между компаниями не поддерживается',
      );
    }

    // Вычисляем новый level
    const newLevel = newParent.level + 1;
    const levelShift = newLevel - unit.level;

    // Транзакция: обновляем сам узел и всех его потомков
    return this.prisma.$transaction(async (tx) => {
      // Обновляем сам узел
      const updated = await tx.organizationUnit.update({
        where: { id },
        data: {
          parentId: newParent.id,
          level: newLevel,
        },
        include: { type: true },
      });

      // Обновляем level у всех потомков
      if (levelShift !== 0) {
        await tx.$executeRaw`
          WITH RECURSIVE tree AS (
            SELECT id FROM organization_units WHERE parent_id = ${id}::uuid
            UNION ALL
            SELECT ou.id FROM organization_units ou
            INNER JOIN tree t ON ou.parent_id = t.id
          )
          UPDATE organization_units
          SET level = level + ${levelShift}
          WHERE id IN (SELECT id FROM tree)
        `;
      }

      return updated;
    });
  }

  /**
   * Удаляет узел.
   * Запрещено, если есть дети или назначенные сотрудники.
   */
  async deleteUnit(id: string, permissions: string[]) {
    if (!permissions.includes('organizations.delete')) {
      throw new ForbiddenException('Недостаточно прав для удаления');
    }

    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id },
      include: {
        _count: { select: { children: true, members: true } },
      },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    if (unit._count.children > 0) {
      throw new ForbiddenException(
        `Нельзя удалить: у подразделения ${unit._count.children} дочерних узлов`,
      );
    }

    if (unit._count.members > 0) {
      throw new ForbiddenException(
        `Нельзя удалить: в подразделении ${unit._count.members} сотрудников`,
      );
    }

    await this.prisma.organizationUnit.delete({ where: { id } });
  }

  // ============================================================
  // Участники
  // ============================================================

  /**
   * Назначает пользователя в подразделение с указанной ролью.
   *
   * Проверки:
   * - HR (без organizations.create) может управлять только своей компанией.
   * - Админ — любой компанией.
   */
  async addMember(
    unitId: string,
    dto: AddMemberDto,
    currentUserId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('organizations.member.manage')) {
      throw new ForbiddenException('Недостаточно прав');
    }

    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id: unitId },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    // Проверка прав HR: только своя компания
    await this.assertHrCompanyAccess(currentUserId, unit.companyId, permissions);

    // Проверка пользователя
    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Проверка роли
    const role = await this.prisma.organizationMemberRole.findUnique({
      where: { id: dto.roleId },
    });
    if (!role) {
      throw new NotFoundException('Роль не найдена');
    }
    if (!role.isActive) {
      throw new BadRequestException('Роль неактивна');
    }

    return this.prisma.userOrganizationUnit.upsert({
      where: {
        userId_unitId: { userId: dto.userId, unitId },
      },
      create: {
        userId: dto.userId,
        unitId,
        roleId: dto.roleId,
      },
      update: { roleId: dto.roleId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        role: true,
      },
    });
  }

  /**
   * Меняет роль пользователя в подразделении.
   */
  async updateUserRoleInUnit(
    unitId: string,
    userId: string,
    dto: UpdateUnitMemberDto,
    currentUserId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('organizations.member.manage')) {
      throw new ForbiddenException('Недостаточно прав');
    }

    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id: unitId },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    await this.assertHrCompanyAccess(currentUserId, unit.companyId, permissions);

    const membership = await this.prisma.userOrganizationUnit.findUnique({
      where: { userId_unitId: { userId, unitId } },
    });
    if (!membership) {
      throw new NotFoundException('Пользователь не назначен в это подразделение');
    }

    return this.prisma.userOrganizationUnit.update({
      where: { userId_unitId: { userId, unitId } },
      data: { roleId: dto.roleId },
      include: { role: true },
    });
  }

  /**
   * Снимает пользователя с подразделения.
   */
  async removeMember(
    unitId: string,
    userId: string,
    currentUserId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('organizations.member.manage')) {
      throw new ForbiddenException('Недостаточно прав');
    }

    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id: unitId },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    await this.assertHrCompanyAccess(currentUserId, unit.companyId, permissions);

    const membership = await this.prisma.userOrganizationUnit.findUnique({
      where: { userId_unitId: { userId, unitId } },
    });
    if (!membership) {
      throw new NotFoundException('Пользователь не назначен в это подразделение');
    }

    await this.prisma.userOrganizationUnit.delete({
      where: { userId_unitId: { userId, unitId } },
    });
  }

  /**
   * Возвращает список сотрудников подразделения.
   */
  async findMembers(unitId: string) {
    const unit = await this.prisma.organizationUnit.findUnique({
      where: { id: unitId },
    });
    if (!unit) {
      throw new NotFoundException('Подразделение не найдено');
    }

    return this.prisma.userOrganizationUnit.findMany({
      where: { unitId },
      include: {
        user: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            isActive: true,
          },
        },
        role: true,
      },
      orderBy: [{ role: { position: 'asc' } }, { joinedAt: 'asc' }],
    });
  }

  // ============================================================
  // Проверки доступа
  // ============================================================

  /**
   * Проверяет, имеет ли пользователь право управлять составом указанной компании.
   * Админ (с organizations.create) — всегда. HR — только если его компания совпадает.
   */
  private async assertHrCompanyAccess(
    userId: string,
    companyId: string,
    permissions: string[],
  ): Promise<void> {
    // Админ может всё
    if (permissions.includes('organizations.create')) return;

    // HR — только своя компания
    const hrCompanyIds = await this.getHrCompanyIds(userId);
    if (!hrCompanyIds.includes(companyId)) {
      throw new ForbiddenException(
        'Вы можете управлять составом только своей компании',
      );
    }
  }
}
