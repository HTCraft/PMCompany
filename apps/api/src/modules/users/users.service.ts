import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { AdminUpdateUserDto } from './dto/admin-update-user.dto';
import { AddressDto } from './dto/address.dto';
import { isForeignKeyViolation } from '../../common/utils/prisma-error.util';
import { join } from 'path';
import { randomUUID } from 'crypto';
import {
  processAvatar,
  deleteAvatarFiles,
} from '../../common/utils/image-processor';
import { AVATAR_DIR_PATH } from './avatar-upload.config';
import * as fs from 'fs/promises';

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Профиль текущего пользователя
  // ============================================================

  async getMyProfile(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { address: true },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const roles = await this.rbac.getUserRoles(userId);
    const permissions = await this.rbac.getUserPermissions(userId);

    return this.sanitize(user, roles, permissions);
  }

  async updateMyProfile(userId: string, dto: UpdateProfileDto) {
    const data: Record<string, unknown> = {};

    if (dto.firstName !== undefined) data.firstName = dto.firstName || null;
    if (dto.middleName !== undefined) data.middleName = dto.middleName || null;
    if (dto.lastName !== undefined) data.lastName = dto.lastName || null;
    if (dto.phoneNumber !== undefined)
      data.phoneNumber = dto.phoneNumber || null;
    if (dto.dateOfBirth !== undefined) {
      data.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    }

    await this.prisma.user.update({
      where: { id: userId },
      data,
    });

    return this.getMyProfile(userId);
  }

  // ============================================================
  // Адрес
  // ============================================================

  async getMyAddress(userId: string) {
    const address = await this.prisma.address.findUnique({
      where: { userId },
    });
    return address; // может быть null — это нормально
  }

  async upsertMyAddress(userId: string, dto: AddressDto) {
    // Проверим, что пользователь существует
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const normalized = this.normalizeAddress(dto);

    return this.prisma.address.upsert({
      where: { userId },
      create: { userId, ...normalized },
      update: normalized,
    });
  }

  async deleteMyAddress(userId: string) {
    const existing = await this.prisma.address.findUnique({
      where: { userId },
    });
    if (!existing) {
      throw new NotFoundException('Адрес не найден');
    }
    await this.prisma.address.delete({ where: { userId } });
  }

  // ============================================================
  // Админские методы
  // ============================================================

  async findAll(params: {
    page?: number;
    limit?: number;
    search?: string;
  }) {
    const page = Math.max(1, params.page ?? 1);
    const limit = Math.min(100, Math.max(1, params.limit ?? 20));
    const skip = (page - 1) * limit;

    const where = params.search
      ? {
          OR: [
            { email: { contains: params.search, mode: 'insensitive' as const } },
            {
              firstName: { contains: params.search, mode: 'insensitive' as const },
            },
            {
              lastName: { contains: params.search, mode: 'insensitive' as const },
            },
          ],
        }
      : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          address: true,
          roles: { include: { role: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return {
      items: items.map((u) => ({
        id: u.id,
        email: u.email,
        firstName: u.firstName,
        middleName: u.middleName,
        lastName: u.lastName,
        phoneNumber: u.phoneNumber,
        dateOfBirth: u.dateOfBirth,
        isActive: u.isActive,
        createdAt: u.createdAt,
        address: u.address,
        roles: u.roles.map((r) => r.role.name),
      })),
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findOne(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        address: true,
        roles: { include: { role: true } },
        groupMember: { include: { group: true } },
      },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const permissions = await this.rbac.getUserPermissions(id);

    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      middleName: user.middleName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      dateOfBirth: user.dateOfBirth,
      isActive: user.isActive,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      address: user.address,
      roles: user.roles.map((r) => r.role.name),
      groups: user.groupMember.map((g) => ({
        name: g.group.name,
        displayName: g.group.displayName,
        role: g.role,
      })),
      permissions,
    };
  }

  async adminUpdate(id: string, dto: AdminUpdateUserDto) {
    const user = await this.prisma.user.findUnique({ where: { id } });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    const data: Record<string, unknown> = {};

    if (dto.email !== undefined) data.email = dto.email;
    if (dto.firstName !== undefined) data.firstName = dto.firstName || null;
    if (dto.middleName !== undefined) data.middleName = dto.middleName || null;
    if (dto.lastName !== undefined) data.lastName = dto.lastName || null;
    if (dto.phoneNumber !== undefined)
      data.phoneNumber = dto.phoneNumber || null;
    if (dto.dateOfBirth !== undefined) {
      data.dateOfBirth = dto.dateOfBirth ? new Date(dto.dateOfBirth) : null;
    }
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    await this.prisma.user.update({ where: { id }, data });

    return this.findOne(id);
  }

  async remove(id: string) {
  const user = await this.prisma.user.findUnique({ where: { id } });
  if (!user) {
    throw new NotFoundException('Пользователь не найден');
  }

  try {
    await this.prisma.user.delete({ where: { id } });
  } catch (e) {
    if (isForeignKeyViolation(e)) {
      throw new ForbiddenException(
        'Нельзя удалить пользователя: с ним связаны объявления, сообщения форума, чата или другие записи',
      );
    }
    throw e;
  }
}
  // ============================================================
  // Вспомогательные методы
  // ============================================================

  private sanitize(
    user: {
      id: string;
      email: string;
      firstName: string | null;
      middleName: string | null;
      lastName: string | null;
      phoneNumber: string | null;
      dateOfBirth: Date | null;
      isActive: boolean;
      createdAt: Date;
      address: unknown;
      avatarLarge: string | null;
      avatarSmall: string | null;
    },
    roles: string[],
    permissions: string[],
  ) {
    return {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      middleName: user.middleName,
      lastName: user.lastName,
      phoneNumber: user.phoneNumber,
      dateOfBirth: user.dateOfBirth,
      isActive: user.isActive,
      createdAt: user.createdAt,
      address: user.address,
      roles,
      permissions,
      avatarSmall: user.avatarSmall,
      avatarLarge: user.avatarLarge,
    };
  }

  private normalizeAddress(dto: AddressDto) {
    return {
      region: dto.region || null,
      province: dto.province || null,
      locality: dto.locality || null,
      street: dto.street || null,
      house: dto.house || null,
      building: dto.building || null,
      structure: dto.structure || null,
      apartment: dto.apartment || null,
    };
  }

    // ============================================================
  // Аватар
  // ============================================================

  /**
   * Загружает и обрабатывает аватар пользователя.
   * Создаёт два размера: 64x64 и 256x256 в WebP.
   * Исходный файл удаляется после обработки.
   */
  async uploadAvatar(
    userId: string,
    file: { path: string; filename: string; originalname: string },
  ) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    // Обрабатываем — создаём 2 размера, удаляем исходник
    const baseName = randomUUID();
    let files;

    try {
      files = await processAvatar(file.path, AVATAR_DIR_PATH, baseName);
    } catch (e) {
      throw new BadRequestException(
        e instanceof Error ? e.message : 'Не удалось обработать изображение',
      );
    }

    // Если у пользователя был старый аватар — удаляем файлы с диска
    if (user.avatarSmall || user.avatarLarge) {
      await deleteAvatarFiles(AVATAR_DIR_PATH, {
        small: user.avatarSmall,
        large: user.avatarLarge,
      });
    }

    // Обновляем запись
    return this.prisma.user.update({
      where: { id: userId },
      data: {
        avatarSmall: files.small,
        avatarLarge: files.large,
      },
      select: {
        id: true,
        email: true,
        avatarSmall: true,
        avatarLarge: true,
      },
    });
  }

  /**
   * Удаляет аватар пользователя.
   */
  async deleteAvatar(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    if (!user.avatarSmall && !user.avatarLarge) {
      // Нечего удалять — молча возвращаем OK
      return { ok: true };
    }

    // Удаляем файлы с диска
    await deleteAvatarFiles(AVATAR_DIR_PATH, {
      small: user.avatarSmall,
      large: user.avatarLarge,
    });

    // Обнуляем поля в БД
    await this.prisma.user.update({
      where: { id: userId },
      data: {
        avatarSmall: null,
        avatarLarge: null,
      },
    });

    return { ok: true };
  }

  /**
   * Возвращает URL-ы аватара для отдачи на фронтенд.
   * Используется в других местах для добавления к ответам.
   */
  buildAvatarUrls(user: {
    avatarSmall?: string | null;
    avatarLarge?: string | null;
  }) {
    return {
      avatarSmallUrl: user.avatarSmall
        ? `/uploads/avatars/${user.avatarSmall}`
        : null,
      avatarLargeUrl: user.avatarLarge
        ? `/uploads/avatars/${user.avatarLarge}`
        : null,
    };
  }
}
