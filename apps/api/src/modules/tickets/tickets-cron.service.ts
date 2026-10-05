import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '@prisma/client';

@Injectable()
export class TicketsCronService {
  private readonly logger = new Logger(TicketsCronService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /**
   * Каждые 15 минут:
   * 1. Обновляет флаги просрочки у заявок.
   * 2. Находит новые просрочки и уведомляет SUPPORT/админов.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async checkOverdue() {
    try {
      this.logger.log('CRON вызван');
      // 1. Обновляем флаги
      const updated = await this.recalculateOverdueFlags();
      if (updated > 0) {
        this.logger.log(`Обновлено флагов просрочки: ${updated}`);
      }

      // 2. Находим только что просроченные (в окне последних 12 минут — с запасом к cron)
      const newlyOverdue = await this.findNewlyOverdueTickets();

      if (newlyOverdue.length === 0) return;

      this.logger.warn(`Обнаружено новых просрочек: ${newlyOverdue.length}`);

      // 3. Уведомляем SUPPORT и админов
      await this.notifySupportAboutOverdue(newlyOverdue);
    } catch (e) {
      this.logger.error(
        `Ошибка проверки просрочки: ${e instanceof Error ? e.message : e}`,
        e instanceof Error ? e.stack : undefined,
      );
    }
  }

  /**
   * Массово обновляет флаги isResponseOverdue / isResolutionOverdue.
   * Возвращает количество обновлённых записей.
   */
  private async recalculateOverdueFlags(): Promise<number> {
    const now = new Date();

    const responseOverdue = await this.prisma.ticket.updateMany({
      where: {
        firstResponseAt: null,
        responseDueAt: { lt: now },
        isResponseOverdue: false,
        status: { isFinal: false },
      },
      data: { isResponseOverdue: true },
    });

    const resolutionOverdue = await this.prisma.ticket.updateMany({
      where: {
        closedAt: null,
        resolutionDueAt: { lt: now },
        isResolutionOverdue: false,
        status: { isFinal: false },
      },
      data: { isResolutionOverdue: true },
    });

    return responseOverdue.count + resolutionOverdue.count;
  }

  /**
   * Находит заявки, которые стали просроченными в последние 12 минут.
   * Это «новые» просрочки, по которым ещё не отправляли уведомления.
   */
  private async findNewlyOverdueTickets(): Promise<
    Array<{
      id: string;
      number: number;
      title: string;
      authorId: string;
      assigneeId: string | null;
      reason: 'response' | 'resolution';
    }>
  > {
    const now = new Date();
    const windowStart = new Date(now.getTime() - 12 * 60 * 1000);

    // Заявки с недавно просроченной реакцией
    const responseOverdue = await this.prisma.ticket.findMany({
      where: {
        firstResponseAt: null,
        responseDueAt: { gte: windowStart, lt: now },
        isResponseOverdue: true,
        status: { isFinal: false },
      },
      select: {
        id: true,
        number: true,
        title: true,
        authorId: true,
        assigneeId: true,
      },
    });

    // Заявки с недавно просроченным решением
    const resolutionOverdue = await this.prisma.ticket.findMany({
      where: {
        closedAt: null,
        resolutionDueAt: { gte: windowStart, lt: now },
        isResolutionOverdue: true,
        status: { isFinal: false },
      },
      select: {
        id: true,
        number: true,
        title: true,
        authorId: true,
        assigneeId: true,
      },
    });

    const result: Array<{
      id: string;
      number: number;
      title: string;
      authorId: string;
      assigneeId: string | null;
      reason: 'response' | 'resolution';
    }> = [];

    for (const t of responseOverdue) {
      result.push({ ...t, reason: 'response' });
    }
    for (const t of resolutionOverdue) {
      result.push({ ...t, reason: 'resolution' });
    }

    // Убираем дубли по id (заявка могла попасть в оба списка, если просрочены оба SLA)
    const seen = new Set<string>();
    return result.filter((t) => {
      if (seen.has(t.id)) return false;
      seen.add(t.id);
      return true;
    });
  }

  /**
   * Отправляет уведомления о просроченных заявках SUPPORT и админам.
   */
  private async notifySupportAboutOverdue(
    tickets: Array<{
      id: string;
      number: number;
      title: string;
      authorId: string;
      assigneeId: string | null;
      reason: 'response' | 'resolution';
    }>,
  ): Promise<void> {
    // 1. Собираем получателей: все с правом tickets.view.all
    const recipients = await this.prisma.user.findMany({
      where: {
        isActive: true,
        roles: {
          some: {
            role: {
              permissions: {
                some: {
                  permission: { name: 'tickets.view.all' },
                },
              },
            },
          },
        },
      },
      select: { id: true },
    });

    if (recipients.length === 0) {
      this.logger.warn(
        'Нет получателей с правом tickets.view.all — уведомления о просрочке не отправлены',
      );
      return;
    }

    const recipientIds = recipients.map((r) => r.id);

    // 2. Для каждой просроченной заявки создаём уведомления
    for (const ticket of tickets) {
      const reasonText =
        ticket.reason === 'response'
          ? 'просрочен срок реакции'
          : 'просрочен срок решения';

      const title = `Заявка #${ticket.number} — ${reasonText}`;
      const body = ticket.title;

      // Уведомляем всех, кроме исполнителя (если он есть)
      const targetIds = recipientIds.filter(
        (id) => id !== ticket.assigneeId,
      );

      if (targetIds.length === 0) continue;

      await this.notifications.notifyUsers(targetIds, {
        type: NotificationType.SYSTEM,
        title,
        body,
        link: `/tickets-view.html?id=${ticket.id}`,
        metadata: {
          ticketId: ticket.id,
          ticketNumber: ticket.number,
          reason: ticket.reason,
        },
      });
    }

    this.logger.log(
      `Отправлено уведомлений о просрочке: ${tickets.length} заявок × ${recipientIds.length} получателей`,
    );
  }

  /**
   * Ручной вызов проверки (для отладки / админского эндпоинта).
   */
  async triggerCheckNow() {
    await this.checkOverdue();
  }
}
