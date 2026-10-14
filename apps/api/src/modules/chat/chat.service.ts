import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { QueryMessagesDto } from './dto/query-messages.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { AddRoomMemberDto } from './dto/add-room-member.dto';
import { ChatAttachmentType } from '@prisma/client';
import { unlink } from 'fs/promises';
import { join } from 'path';
import { CHAT_UPLOAD_PATHS } from './upload.config';

@Injectable()
export class ChatService {
  private readonly logger = new Logger(ChatService.name);
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================
  // Комнаты — список и доступ
  // ============================================================

  /**
   * Возвращает список комнат, доступных пользователю:
   * - все активные системные комнаты
   * - комнаты, в которых пользователь явно участник
   * - комнаты, привязанные к группам пользователя (через группу)
   */
  async findUserRooms(userId: string) {
    // Сначала получаем все группы пользователя
    const userGroups = await this.prisma.groupMember.findMany({
      where: { userId },
      select: { groupId: true },
    });
    const groupIds = userGroups.map((g) => g.groupId);

    const rooms = await this.prisma.chatRoom.findMany({
      where: {
        isActive: true,
        OR: [
          { isSystem: true },
          { groupId: { in: groupIds } },
          { members: { some: { userId } } },
        ],
      },
      include: {
        group: { select: { id: true, name: true, displayName: true } },
        _count: { select: { members: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { displayName: 'asc' }],
    });

    // Для каждой комнаты считаем непрочитанные
    const roomsWithUnread = await Promise.all(
      rooms.map(async (room) => {
        const unread = await this.getUnreadCount(room.id, userId);
        return { ...room, unreadCount: unread };
      }),
    );

    return roomsWithUnread;
  }

  /**
   * Возвращает комнату с проверкой доступа.
   * Доступ: системная, участник, или состоит в связанной группе.
   */
  async findRoomById(roomId: string, userId: string) {
    const room = await this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      include: {
        group: { select: { id: true, name: true, displayName: true } },
        _count: { select: { members: true } },
      },
    });

    if (!room) {
      throw new NotFoundException('Комната не найдена');
    }
    if (!room.isActive) {
      throw new NotFoundException('Комната неактивна');
    }

    const hasAccess = await this.checkUserAccessToRoom(room, userId);
    if (!hasAccess) {
      throw new ForbiddenException('Нет доступа к этой комнате');
    }

    return room;
  }

  /**
   * Проверка, может ли пользователь зайти в комнату.
   * Используется и в REST, и в WebSocket-шлюзе.
   */
  async checkUserAccessToRoom(
  room: { id: string; isSystem: boolean; groupId: string | null },
  userId: string,
): Promise<boolean> {
  // Системные комнаты — доступны всем
  if (room.isSystem) return true;

  // Администраторы чата — доступ ко всем комнатам
  const canManage = await this.prisma.userRole.findFirst({
    where: {
      userId,
      role: {
        permissions: {
          some: {
            permission: { name: 'chat.room.manage' },
          },
        },
      },
    },
  });
  if (canManage) return true;

  // Комната привязана к группе — проверяем членство
  if (room.groupId) {
    const membership = await this.prisma.groupMember.findUnique({
      where: { userId_groupId: { userId, groupId: room.groupId } },
    });
    if (membership) return true;
  }

  // Прямое членство в комнате
  const roomMember = await this.prisma.chatRoomMember.findUnique({
    where: { roomId_userId: { roomId: room.id, userId } },
  });

  return roomMember !== null;
}

  // ============================================================
  // Сообщения
  // ============================================================

  async findMessages(roomId: string, query: QueryMessagesDto, userId: string) {
    // Проверяем доступ
    await this.findRoomById(roomId, userId);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 50));
    const skip = (page - 1) * limit;

    const where: Prisma.ChatMessageWhereInput = { roomId, isDeleted: false  };

    // Загрузка «вверх» — до указанного сообщения
    if (query.beforeId) {
      const before = await this.prisma.chatMessage.findUnique({
        where: { id: query.beforeId },
      });
      if (before) {
        where.createdAt = { lt: before.createdAt };
      }
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.chatMessage.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          author: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarSmall: true,
              avatarLarge: true,
            },
          },
          attachments: {
            orderBy: { position: 'asc' },
          },
        },
      }),
      this.prisma.chatMessage.count({ where: { roomId } }),
    ]);

    // Мягко удалённые — заменяем контент, скрываем автора
    const sanitized = items.map((m) => m.isDeleted
      ? { ...m, content: '[Сообщение удалено]', author: null, attachments: [] }
      : m,
    );

    return {
      items: sanitized.reverse(), // от старых к новым для отображения
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async createMessage(
  roomId: string,
  dto: { content?: string; attachments?: Array<{
    filename: string;
    originalName: string;
    mimeType: string;
    size: number;
    type: ChatAttachmentType;
    previewFilename?: string;
  }> },
  userId: string,
) {
  await this.findRoomById(roomId, userId);

  const hasContent = dto.content && dto.content.trim().length > 0;
  const hasAttachments = dto.attachments && dto.attachments.length > 0;

  if (!hasContent && !hasAttachments) {
    throw new BadRequestException(
      'Сообщение должно содержать текст или вложение',
    );
  }

  const message = await this.prisma.chatMessage.create({
    data: {
      roomId,
      authorId: userId,
      content: hasContent ? dto.content!.trim() : null,
      attachments: hasAttachments
        ? {
            create: dto.attachments!.map((a, idx) => ({
              filename: a.filename,
              originalName: a.originalName,
              mimeType: a.mimeType,
              size: a.size,
              type: a.type,
              position: idx,
            })),
          }
        : undefined,
    },
    include: {
      author: {
        select: {
          id: true,
          email: true,
          firstName: true,
          lastName: true,
          avatarSmall: true,
          avatarLarge: true,
        },
      },
      attachments: {
        orderBy: { position: 'asc' },
      },
    },
  });

  // Обновляем lastReadAt автора
  await this.prisma.chatRoomMember.upsert({
    where: { roomId_userId: { roomId, userId } },
    create: { roomId, userId, lastReadAt: new Date() },
    update: { lastReadAt: new Date() },
  });

  return message;
}

  async updateMessage(
    messageId: string,
    dto: UpdateMessageDto,
    userId: string,
  ) {
    const message = await this.prisma.chatMessage.findUnique({
      where: { id: messageId },
    });
    if (!message) {
      throw new NotFoundException('Сообщение не найдено');
    }
    if (message.isDeleted) {
      throw new BadRequestException('Сообщение удалено');
    }
    if (message.authorId !== userId) {
      throw new ForbiddenException('Можно редактировать только свои сообщения');
    }

    // Проверка временного окна: 15 минут
    const editWindowMs = 15 * 60 * 1000;
    if (Date.now() - message.createdAt.getTime() > editWindowMs) {
      throw new ForbiddenException(
        'Редактировать можно только сообщения младше 15 минут',
      );
    }

    return this.prisma.chatMessage.update({
      where: { id: messageId },
      data: {
        content: dto.content,
        editedAt: new Date(),
      },
      include: {
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
            avatarLarge: true,
          },
        },
        attachments: {
          orderBy: { position: 'asc' },
        },
      },
    });
  }

async deleteMessage(
  messageId: string,
  userId: string,
  permissions: string[],
) {
  const message = await this.prisma.chatMessage.findUnique({
    where: { id: messageId },
    include: { attachments: true },
  });

  if (!message) {
    throw new NotFoundException('Сообщение не найдено');
  }

  if (message.isDeleted) return message;

  const isOwn = message.authorId === userId;
  const canDeleteAny = permissions.includes('chat.message.delete.any');
  const canDeleteOwn = permissions.includes('chat.message.delete.own');

  if (!(canDeleteAny || (isOwn && canDeleteOwn))) {
    throw new ForbiddenException('Недостаточно прав для удаления');
  }

  // Сохраняем attachments в локальную переменную ДО обновления
  const attachmentsToDelete = message.attachments;

  const updated = await this.prisma.chatMessage.update({
    where: { id: messageId },
    data: {
      isDeleted: true,
      deletedAt: new Date(),
      deletedById: userId,
    },
  });

  // Удаляем файлы вложений с диска (асинхронно, не блокируем ответ)
  if (attachmentsToDelete.length > 0) {
    this.deleteAttachmentFiles(attachmentsToDelete).catch((e) => {
      this.logger.error(
        `Не удалось удалить файлы вложений: ${e instanceof Error ? e.message : e}`,
      );
    });
  }

  return updated;
}

/**
 * Удаляет файлы вложений с диска.
 * Записи в БД остаются (для аудита), но файлы — нет.
 */
private async deleteAttachmentFiles(
  attachments: Array<{ filename: string; type: string }>,
): Promise<void> {
  for (const att of attachments) {
    const dir = att.type === 'VIDEO' ? CHAT_UPLOAD_PATHS.video : CHAT_UPLOAD_PATHS.base;
    const filePath = join(dir, att.filename);
    await unlink(filePath).catch(() => {
      // файл уже удалён или не существует — игнорируем
    });

    // Если видео — удаляем и превью
    if (att.type === 'VIDEO') {
      // Превью хранится с тем же именем, но с расширением .jpg
      const previewName = att.filename.replace(/\.[^.]+$/, '.jpg');
      const previewPath = join(CHAT_UPLOAD_PATHS.previews, previewName);
      await unlink(previewPath).catch(() => {
        // игнорируем
      });
    }
  }
}

  // ============================================================
  // Прочитано / непрочитано
  // ============================================================

  async markAsRead(roomId: string, userId: string) {
    await this.findRoomById(roomId, userId);

    return this.prisma.chatRoomMember.upsert({
      where: { roomId_userId: { roomId, userId } },
      create: {
        roomId,
        userId,
        lastReadAt: new Date(),
      },
      update: { lastReadAt: new Date() },
    });
  }

  async getUnreadCount(roomId: string, userId: string): Promise<number> {
    const member = await this.prisma.chatRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });

    // Если пользователь не участник комнаты явно — считаем все сообщения
    // (для системных комнат, где нет записи в членах)
    const since = member?.lastReadAt ?? new Date(0);

    return this.prisma.chatMessage.count({
      where: {
        roomId,
        createdAt: { gt: since },
        authorId: { not: userId },
        isDeleted: false,
      },
    });
  }

  // ============================================================
  // Управление комнатами (админ)
  // ============================================================

  async findAllRooms() {
    return this.prisma.chatRoom.findMany({
      include: {
        group: { select: { id: true, name: true, displayName: true } },
        _count: { select: { members: true, messages: true } },
      },
      orderBy: [{ isSystem: 'desc' }, { displayName: 'asc' }],
    });
  }

  async createRoom(dto: CreateRoomDto, creatorId: string) {
    const existing = await this.prisma.chatRoom.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Комната "${dto.name}" уже существует`);
    }

    if (dto.groupId) {
      const groupRoom = await this.prisma.chatRoom.findUnique({
        where: { groupId: dto.groupId },
      });
      if (groupRoom) {
        throw new BadRequestException(
          'У этой группы уже есть комната чата',
        );
      }
    }

    return this.prisma.chatRoom.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        groupId: dto.groupId ?? null,
        isActive: dto.isActive ?? true,
        creatorId,
      },
      include: {
        group: { select: { id: true, name: true, displayName: true } },
      },
    });
  }

  async updateRoom(id: string, dto: UpdateRoomDto) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id } });
    if (!room) {
      throw new NotFoundException('Комната не найдена');
    }

    if (dto.name && dto.name !== room.name) {
      const conflict = await this.prisma.chatRoom.findUnique({
        where: { name: dto.name },
      });
      if (conflict) {
        throw new BadRequestException(`Комната "${dto.name}" уже существует`);
      }
    }

    return this.prisma.chatRoom.update({
      where: { id },
      data: {
        ...(dto.name !== undefined && { name: dto.name }),
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.groupId !== undefined && { groupId: dto.groupId }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteRoom(id: string) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id } });
    if (!room) {
      throw new NotFoundException('Комната не найдена');
    }
    if (room.isSystem) {
      throw new ForbiddenException('Системную комнату нельзя удалить');
    }

    // Каскадно удалит сообщения и участников через onDelete: Cascade
    await this.prisma.chatRoom.delete({ where: { id } });
  }

  // ============================================================
  // Участники комнаты
  // ============================================================

  async findRoomMembers(roomId: string) {
    return this.prisma.chatRoomMember.findMany({
      where: { roomId },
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
      orderBy: { joinedAt: 'asc' },
    });
  }

  async addRoomMember(roomId: string, dto: AddRoomMemberDto) {
    const room = await this.prisma.chatRoom.findUnique({ where: { id: roomId } });
    if (!room) {
      throw new NotFoundException('Комната не найдена');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: dto.userId },
    });
    if (!user) {
      throw new NotFoundException('Пользователь не найден');
    }

    return this.prisma.chatRoomMember.upsert({
      where: { roomId_userId: { roomId, userId: dto.userId } },
      create: {
        roomId,
        userId: dto.userId,
        role: dto.role ?? 'MEMBER',
      },
      update: { role: dto.role ?? 'MEMBER' },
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
    });
  }

  async removeRoomMember(roomId: string, userId: string) {
    const member = await this.prisma.chatRoomMember.findUnique({
      where: { roomId_userId: { roomId, userId } },
    });
    if (!member) {
      throw new NotFoundException('Пользователь не является участником комнаты');
    }

    await this.prisma.chatRoomMember.delete({
      where: { roomId_userId: { roomId, userId } },
    });
  }

  // ============================================================
  // Вспомогательные методы для WebSocket-шлюза
  // ============================================================

  /**
   * Возвращает список ID комнат, к которым у пользователя есть доступ.
   * Используется при подключении WebSocket для подписки на комнаты.
   */
  async getUserAccessibleRoomIds(userId: string): Promise<string[]> {
    const userGroups = await this.prisma.groupMember.findMany({
      where: { userId },
      select: { groupId: true },
    });
    const groupIds = userGroups.map((g) => g.groupId);

    const rooms = await this.prisma.chatRoom.findMany({
      where: {
        isActive: true,
        OR: [
          { isSystem: true },
          { groupId: { in: groupIds } },
          { members: { some: { userId } } },
        ],
      },
      select: { id: true },
    });

    return rooms.map((r) => r.id);
  }

    // ============================================================
  // Вспомогательные методы для уведомлений
  // ============================================================

  /**
   * Возвращает базовую информацию о комнате без проверки доступа.
   * Используется для внутренних уведомлений.
   */
  async getRoomBasicInfo(roomId: string) {
    return this.prisma.chatRoom.findUnique({
      where: { id: roomId },
      select: { id: true, name: true, displayName: true, groupId: true },
    });
  }

  /**
   * Возвращает краткую информацию об авторе (для текста уведомления).
   */
  async getAuthorBasicInfo(userId: string) {
    return this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, email: true, firstName: true, lastName: true },
    });
  }

  /**
   * Возвращает список ID участников группы.
   */
  async getGroupMemberIds(groupId: string): Promise<string[]> {
    const members = await this.prisma.groupMember.findMany({
      where: { groupId },
      select: { userId: true },
    });
    return members.map((m) => m.userId);
  }
}
