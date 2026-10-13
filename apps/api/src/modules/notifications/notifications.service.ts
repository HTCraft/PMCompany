import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { NotificationsGateway } from './notifications.gateway';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { CreateNotificationDto } from './dto/create-notification.dto';

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly mail: MailService,
    private readonly gateway: NotificationsGateway,
  ) {}

  // ============================================================
  // Создание уведомлений
  // ============================================================

  /**
   * Создаёт одно уведомление:
   * 1. Записывает в БД
   * 2. Пытается отправить по WebSocket (если пользователь онлайн)
   * 3. Асинхронно отправляет email
   */
  async create(dto: CreateNotificationDto) {
    this.logger.log(`[NotificationsService] create: userId=${dto.userId}, type=${dto.type}`);

    const notification = await this.prisma.notification.create({
      data: {
        userId: dto.userId,
        type: dto.type,
        title: dto.title,
        body: dto.body ?? null,
        link: dto.link ?? null,
        metadata: (dto.metadata ?? undefined) as Prisma.InputJsonValue,
      },
    });

    this.logger.log(`[NotificationsService] create OK: id=${notification.id}`);

    // WebSocket — моментально, если пользователь онлайн
    this.gateway.sendToUser(dto.userId, 'notification:new', notification);

    // Email — асинхронно, не блокирует основной поток
    this.sendEmailAsync(notification.id, dto.userId, {
      title: dto.title,
      body: dto.body,
      link: dto.link,
    });

    return notification;
  }

  /**
   * Массовое создание — например, всем участникам комнаты.
   * Возвращает только те уведомления, что реально созданы (не дубликаты).
   */
  async createMany(items: CreateNotificationDto[]) {
    const created = [];

    for (const item of items) {
      try {
        const notification = await this.create(item);
        created.push(notification);
      } catch (e) {
        this.logger.error(
          `Не удалось создать уведомление для ${item.userId}: ${
            e instanceof Error ? e.message : e
          }`,
        );
      }
    }

    return created;
  }

  private async sendEmailAsync(
    notificationId: string,
    userId: string,
    payload: { title: string; body?: string; link?: string },
  ): Promise<void> {
    // Не блокируем основной поток
    setImmediate(async () => {
      try {
        const user = await this.prisma.user.findUnique({
          where: { id: userId },
          select: { email: true, isActive: true },
        });

        if (!user || !user.isActive) return;

        await this.mail.sendNotificationEmail(user.email, payload);

        await this.prisma.notification.update({
          where: { id: notificationId },
          data: {
            sentByEmail: true,
            emailSentAt: new Date(),
          },
        });
      } catch (e) {
        this.logger.error(
          `Ошибка отправки email для уведомления ${notificationId}: ${
            e instanceof Error ? e.message : e
          }`,
        );
        await this.prisma.notification
          .update({
            where: { id: notificationId },
            data: {
              emailError: e instanceof Error ? e.message : String(e),
            },
          })
          .catch(() => {
            // игнорируем — запись могла быть удалена
          });
      }
    });
  }

  // ============================================================
  // Чтение
  // ============================================================

  async findUserNotifications(
    userId: string,
    query: QueryNotificationsDto,
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.NotificationWhereInput = { userId };
    if (query.isRead !== undefined) {
      where.isRead = query.isRead;
    }

    const [items, total, unread] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
      }),
      this.prisma.notification.count({ where }),
      this.prisma.notification.count({
        where: { userId, isRead: false },
      }),
    ]);

    return {
      items,
      total,
      unreadCount: unread,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async getUnreadCount(userId: string): Promise<number> {
    return this.prisma.notification.count({
      where: { userId, isRead: false },
    });
  }

    /**
   * Счётчики «Новое» для бейджей в дропдауне пользователя.
   * Агрегирует непрочитанные уведомления по группам.
   */
  async getMyCounters(userId: string) {
    const rows = await this.prisma.notification.groupBy({
      by: ['type'],
      where: { userId, isRead: false },
      _count: { _all: true },
    });

    const byType: Record<string, number> = Object.fromEntries(
      rows.map((r) => [r.type, r._count._all]),
    );

    const chat =
      (byType[NotificationType.CHAT_MESSAGE] ?? 0) +
      (byType[NotificationType.CHAT_MENTION] ?? 0);

    const forum =
      (byType[NotificationType.FORUM_REPLY] ?? 0) +
      (byType[NotificationType.FORUM_TOPIC_CREATED] ?? 0);

    const classifieds =
      (byType[NotificationType.LISTING_APPROVED] ?? 0) +
      (byType[NotificationType.LISTING_REJECTED] ?? 0) +
      (byType[NotificationType.LISTING_SOLD] ?? 0) +
      (byType[NotificationType.LISTING_EXPIRED] ?? 0);

    const system = byType[NotificationType.SYSTEM] ?? 0;

    return {
      chat,
      forum,
      classifieds,
      system,
      total: chat + forum + classifieds + system,
    };
  }

  // ============================================================
  // Изменение состояния
  // ============================================================

  async markAsRead(userId: string, id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Уведомление не найдено');
    }

    if (notification.isRead) return notification;

    return this.prisma.notification.update({
      where: { id },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });
  }

  async markAllAsRead(userId: string) {
    const result = await this.prisma.notification.updateMany({
      where: { userId, isRead: false },
      data: {
        isRead: true,
        readAt: new Date(),
      },
    });

    return { updated: result.count };
  }

  async delete(userId: string, id: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });
    if (!notification || notification.userId !== userId) {
      throw new NotFoundException('Уведомление не найдено');
    }

    await this.prisma.notification.delete({ where: { id } });
  }

  async deleteAllRead(userId: string) {
    const result = await this.prisma.notification.deleteMany({
      where: { userId, isRead: true },
    });

    return { deleted: result.count };
  }

  // ============================================================
  // Вспомогательные методы для других сервисов
  // ============================================================

  /**
   * Уведомить пользователей, кроме исключённых ID.
   * Полезно для чата: уведомить всех в комнате, кроме автора сообщения.
   */
  async notifyUsers(
    userIds: string[],
    options: {
      type: NotificationType;
      title: string;
      body?: string;
      link?: string;
      metadata?: Record<string, unknown>;
      excludeUserIds?: string[];
    },
  ) {
    const exclude = new Set(options.excludeUserIds ?? []);
    const targets = userIds.filter((id) => !exclude.has(id));

    return this.createMany(
      targets.map((userId) => ({
        userId,
        type: options.type,
        title: options.title,
        body: options.body,
        link: options.link,
        metadata: options.metadata,
      })),
    );
  }
}
