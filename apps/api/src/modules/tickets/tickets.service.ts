import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { Prisma, NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTicketDto } from './dto/create-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { ChangeStatusDto } from './dto/change-status.dto';
import { ChangePriorityDto } from './dto/change-priority.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { QueryTicketsDto, TicketScope } from './dto/query-tickets.dto';
import { NotificationsService } from '../notifications/notifications.service';

@Injectable()
export class TicketsService {
  private readonly logger = new Logger(TicketsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  // ============================================================
  // Список заявок
  // ============================================================

  async findAll(
    userId: string,
    permissions: string[],
    query: QueryTicketsDto,
  ) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where = this.buildWhereClause(userId, permissions, query);

    const [items, total] = await this.prisma.$transaction([
      this.prisma.ticket.findMany({
        where,
        skip,
        take: limit,
        orderBy: [{ createdAt: 'desc' }],
        include: {
          category: true,
          priority: true,
          status: true,
          author: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarSmall: true,
            },
          },
          assignee: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarSmall: true,
            },
          },
          _count: { select: { comments: true } },
        },
      }),
      this.prisma.ticket.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  /**
   * Формирует WHERE-условие с учётом scope и прав пользователя.
   */
  private buildWhereClause(
    userId: string,
    permissions: string[],
    query: QueryTicketsDto,
  ): Prisma.TicketWhereInput {
    const where: Prisma.TicketWhereInput = {};

    // Scope — определяет видимость
    const scope = query.scope ?? TicketScope.MY;
    const canViewAll = permissions.includes('tickets.view.all');

    if (scope === TicketScope.MY) {
      where.authorId = userId;
    } else if (scope === TicketScope.ASSIGNED) {
      where.assigneeId = userId;
    } else if (scope === TicketScope.ALL) {
      if (!canViewAll) {
        throw new ForbiddenException(
          'Недостаточно прав для просмотра всех заявок',
        );
      }
      // без ограничений
    }

    // Фильтры
    if (query.priorityId) where.priorityId = query.priorityId;
    if (query.categoryId) where.categoryId = query.categoryId;
    if (query.assigneeId) where.assigneeId = query.assigneeId;

    // Фильтр «не назначены»
    if (query.unassigned) {
      where.assigneeId = null;
    }

    // Фильтры по статусу — собираем в один объект
    const statusFilter: Prisma.TicketStatusWhereInput = {};

    if (query.statusId) { statusFilter.id = query.statusId; }
    if (query.statusName) { statusFilter.name = query.statusName; }
    if (query.openOnly) { statusFilter.isFinal = false; }
    if (Object.keys(statusFilter).length > 0) {
      where.status = statusFilter;
    }
    // Только просроченные
    if (query.overdueOnly) {
      where.isResolutionOverdue = true;
    }
    // Поиск
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    return where;
  }

  // ============================================================
  // Карточка заявки
  // ============================================================

  async findById(id: string, userId: string, permissions: string[]) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: {
        category: true,
        priority: true,
        status: true,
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
        assignee: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
            avatarLarge: true,
          },
        },
        comments: {
          orderBy: { createdAt: 'asc' },
          include: {
            author: {
              select: {
                id: true,
                email: true,
                firstName: true,
                lastName: true,
                avatarSmall: true,
              },
            },
          },
        },
      },
    });

    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    await this.assertCanView(ticket, userId, permissions);

    return ticket;
  }

  /**
   * Проверяет, может ли пользователь видеть заявку.
   */
  private async assertCanView(
    ticket: { authorId: string; assigneeId: string | null },
    userId: string,
    permissions: string[],
  ): Promise<void> {
    if (permissions.includes('tickets.view.all')) return;
    if (ticket.authorId === userId) return;
    if (ticket.assigneeId === userId) return;

    throw new ForbiddenException('У вас нет доступа к этой заявке');
  }

  // ============================================================
  // Создание
  // ============================================================

  async create(dto: CreateTicketDto, userId: string) {
    // Проверяем существование справочников
    const [category, priority, status] = await Promise.all([
      this.prisma.ticketCategory.findUnique({ where: { id: dto.categoryId } }),
      this.prisma.ticketPriority.findUnique({ where: { id: dto.priorityId } }),
      this.prisma.ticketStatus.findUnique({ where: { name: 'new' } }),
    ]);

    if (!category || !category.isActive) {
      throw new BadRequestException('Категория не найдена или неактивна');
    }
    if (!priority || !priority.isActive) {
      throw new BadRequestException('Приоритет не найден или неактивен');
    }
    if (!status) {
      throw new BadRequestException(
        'Системный статус "new" не найден. Проверьте seed.',
      );
    }

    // Рассчитываем SLA-дедлайны
    const now = new Date();
    const responseDueAt = this.addHours(now, priority.responseHours);
    const resolutionDueAt = this.addHours(now, priority.resolutionHours);

    const ticket = await this.prisma.ticket.create({
      data: {
        title: dto.title,
        description: dto.description,
        categoryId: dto.categoryId,
        priorityId: dto.priorityId,
        statusId: status.id,
        authorId: userId,
        statusChangedAt: now,
        responseDueAt,
        resolutionDueAt,
      },
      include: {
        category: true,
        priority: true,
        status: true,
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
          },
        },
      },
    });

    // Уведомляем SUPPORT и админов о новой заявке
    this.notifySupportAboutNewTicket(ticket).catch((e) => {
      this.logger.error(
        `Не удалось уведомить SUPPORT о новой заявке: ${
          e instanceof Error ? e.message : e
        }`,
      );
    });

    return ticket;

  }

  // ============================================================
  // Назначение
  // ============================================================

  async assign(
    id: string,
    dto: AssignTicketDto,
    userId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('tickets.assign')) {
      throw new ForbiddenException('Недостаточно прав для назначения');
    }

    const ticket = await this.prisma.ticket.findUnique({ where: { id } });
    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    // Проверяем статус — нельзя назначать на финальные
    const status = await this.prisma.ticketStatus.findUnique({
      where: { id: ticket.statusId },
    });
    if (status?.isFinal) {
      throw new BadRequestException(
        'Нельзя назначить исполнителя на закрытую заявку',
      );
    }

    // Если assigneeId указан — проверяем пользователя
    if (dto.assigneeId) {
      const assignee = await this.prisma.user.findUnique({
        where: { id: dto.assigneeId },
      });
      if (!assignee || !assignee.isActive) {
        throw new BadRequestException(
          'Пользователь не найден или заблокирован',
        );
      }
    }

        const updated = await this.prisma.ticket.update({
      where: { id },
      data: {
        assigneeId: dto.assigneeId ?? null,
      },
      include: {
        assignee: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
          },
        },
      },
    });

    // Уведомляем нового исполнителя (если он есть и не назначает сам себя)
    if (
      updated.assigneeId &&
      updated.assigneeId !== userId
    ) {
      this.notifications
        .create({
          userId: updated.assigneeId,
          type: NotificationType.SYSTEM,
          title: `Вам назначена заявка #${ticket.number}`,
          body: ticket.title,
          link: `/tickets-view.html?id=${ticket.id}`,
          metadata: {
            ticketId: ticket.id,
            ticketNumber: ticket.number,
          },
        })
        .catch((e) => {
          this.logger.error(
            `Не удалось уведомить исполнителя: ${
              e instanceof Error ? e.message : e
            }`,
          );
        });
    }

    return updated;
  }


    // ============================================================
  // Смена статуса
  // ============================================================

  async changeStatus(
    id: string,
    dto: ChangeStatusDto,
    userId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('tickets.update.status')) {
      throw new ForbiddenException('Недостаточно прав для смены статуса');
    }

    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
      include: { status: true, priority: true },
    });
    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    const newStatus = await this.prisma.ticketStatus.findUnique({
      where: { id: dto.statusId },
    });
    if (!newStatus || !newStatus.isActive) {
      throw new BadRequestException('Статус не найден или неактивен');
    }

    if (ticket.statusId === newStatus.id) {
      throw new BadRequestException('Заявка уже в этом статусе');
    }

    const now = new Date();
    const data: Prisma.TicketUpdateInput = {
      status: { connect: { id: newStatus.id } },
      statusChangedAt: now,
    };

    // Если статус стал "in_progress" и это первая реакция — фиксируем firstResponseAt
    if (newStatus.name === 'in_progress' && !ticket.firstResponseAt) {
      data.firstResponseAt = now;
    }

    // Если статус финальный — устанавливаем closedAt
    if (newStatus.isFinal && !ticket.closedAt) {
      data.closedAt = now;
    }

    // Если возвращаем из финального — сбрасываем closedAt
    if (!newStatus.isFinal && ticket.closedAt) {
      data.closedAt = null;
    }

    // Транзакция: обновление + комментарий (если передан)
        const updated = await this.prisma.$transaction(async (tx) => {
      const result = await tx.ticket.update({
        where: { id },
        data,
        include: {
          category: true,
          priority: true,
          status: true,
          author: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarSmall: true,
            },
          },
          assignee: {
            select: {
              id: true,
              email: true,
              firstName: true,
              lastName: true,
              avatarSmall: true,
            },
          },
        },
      });

      if (dto.comment && dto.comment.trim()) {
        await tx.ticketComment.create({
          data: {
            ticketId: id,
            authorId: userId,
            content: `[Смена статуса на «${newStatus.displayName}»]\n\n${dto.comment.trim()}`,
            isInternal: false,
          },
        });
      }

      return result;
    });

    // Уведомляем автора, если статус меняет не он
    if (ticket.authorId !== userId) {
      this.notifications
        .create({
          userId: ticket.authorId,
          type: NotificationType.SYSTEM,
          title: `Заявка #${ticket.number} — статус изменён`,
          body: `Новый статус: «${newStatus.displayName}»`,
          link: `/tickets-view.html?id=${ticket.id}`,
          metadata: {
            ticketId: ticket.id,
            ticketNumber: ticket.number,
            newStatus: newStatus.name,
          },
        })
        .catch((e) => {
          this.logger.error(
            `Не удалось уведомить автора о смене статуса: ${
              e instanceof Error ? e.message : e
            }`,
          );
        });
    }

    return updated;
  }

  // ============================================================
  // Смена приоритета
  // ============================================================

  async changePriority(
    id: string,
    dto: ChangePriorityDto,
    userId: string,
    permissions: string[],
  ) {
    if (!permissions.includes('tickets.assign')) {
      // Право "tickets.assign" у нас означает "управление заявкой" — можно
      // и приоритет менять. Если захотите разделить — добавим отдельное право.
      throw new ForbiddenException('Недостаточно прав');
    }

    const ticket = await this.prisma.ticket.findUnique({
      where: { id },
    });
    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    const newPriority = await this.prisma.ticketPriority.findUnique({
      where: { id: dto.priorityId },
    });
    if (!newPriority || !newPriority.isActive) {
      throw new BadRequestException('Приоритет не найден или неактивен');
    }

    if (ticket.priorityId === newPriority.id) {
      throw new BadRequestException('Приоритет уже установлен');
    }

    // Вариант B: пересчитываем SLA от момента смены приоритета
    const now = new Date();
    const responseDueAt = ticket.firstResponseAt
      ? ticket.responseDueAt
      : this.addHours(now, newPriority.responseHours);
    const resolutionDueAt = this.addHours(now, newPriority.resolutionHours);

    return this.prisma.ticket.update({
      where: { id },
      data: {
        priorityId: newPriority.id,
        // Реакция уже была — не пересчитываем; если нет — пересчитываем
        responseDueAt,
        resolutionDueAt,
        // Сбрасываем флаг просрочки — cron пересчитает на следующем запуске
        isResolutionOverdue: false,
      },
      include: {
        category: true,
        priority: true,
        status: true,
      },
    });
  }

  // ============================================================
  // Комментарии
  // ============================================================

  async findComments(
    ticketId: string,
    userId: string,
    permissions: string[],
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
    });
    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    await this.assertCanView(ticket, userId, permissions);

    const canSeeInternal = permissions.includes('tickets.comment.internal');

    return this.prisma.ticketComment.findMany({
      where: {
        ticketId,
        // Внутренние комментарии видят только те, у кого есть право
        ...(canSeeInternal ? {} : { isInternal: false }),
      },
      orderBy: { createdAt: 'asc' },
      include: {
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
          },
        },
      },
    });
  }

  async createComment(
    ticketId: string,
    dto: CreateCommentDto,
    userId: string,
    permissions: string[],
  ) {
    const ticket = await this.prisma.ticket.findUnique({
      where: { id: ticketId },
      include: { status: true },
    });
    if (!ticket) {
      throw new NotFoundException('Заявка не найдена');
    }

    await this.assertCanView(ticket, userId, permissions);

    // Внутренние комментарии — только SUPPORT и админы
    if (dto.isInternal && !permissions.includes('tickets.comment.internal')) {
      throw new ForbiddenException(
        'Нет прав для создания внутреннего комментария',
      );
    }

    // Нельзя комментировать закрытую заявку (финальный статус)
    if (ticket.status.isFinal) {
      const canClose = permissions.includes('tickets.close');
      if (!canClose) {
        throw new BadRequestException(
          'Заявка закрыта — комментарии недоступны',
        );
      }
    }

    const comment = await this.prisma.ticketComment.create({
      data: {
        ticketId,
        authorId: userId,
        content: dto.content,
        isInternal: dto.isInternal ?? false,
      },
      include: {
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
            avatarSmall: true,
          },
        },
      },
    });

    // Если это первый комментарий от SUPPORT и firstResponseAt ещё не установлен — фиксируем
    if (
      !ticket.firstResponseAt &&
      !dto.isInternal &&
      permissions.includes('tickets.view.all')
    ) {
      await this.prisma.ticket.update({
        where: { id: ticketId },
        data: { firstResponseAt: new Date() },
      });
    }

        // Уведомляем участников заявки (только для внешних комментариев)
    if (!dto.isInternal) {
      const notifyIds = new Set<string>();

      // Автор — если комментирует не он
      if (ticket.authorId !== userId) {
        notifyIds.add(ticket.authorId);
      }

      // Исполнитель — если комментирует не он
      if (ticket.assigneeId && ticket.assigneeId !== userId) {
        notifyIds.add(ticket.assigneeId);
      }

      if (notifyIds.size > 0) {
        const commentAuthor = comment.author;
        const authorName =
          [commentAuthor.firstName, commentAuthor.lastName]
            .filter(Boolean)
            .join(' ') || commentAuthor.email;

        this.notifications
          .notifyUsers(Array.from(notifyIds), {
            type: NotificationType.SYSTEM,
            title: `Новый комментарий к заявке #${ticket.number}`,
            body: `${authorName}: ${dto.content.slice(0, 100)}${dto.content.length > 100 ? '…' : ''}`,
            link: `/tickets-view.html?id=${ticket.id}`,
            metadata: {
              ticketId: ticket.id,
              ticketNumber: ticket.number,
            },
          })
          .catch((e) => {
            this.logger.error(
              `Не удалось уведомить о комментарии: ${
                e instanceof Error ? e.message : e
              }`,
            );
          });
      }
    }

    return comment;
  }

  async deleteComment(
    commentId: string,
    userId: string,
    permissions: string[],
  ) {
    const comment = await this.prisma.ticketComment.findUnique({
      where: { id: commentId },
    });
    if (!comment) {
      throw new NotFoundException('Комментарий не найден');
    }

    const isOwn = comment.authorId === userId;
    const canDeleteAny = permissions.includes('tickets.comment.internal');

    if (!isOwn && !canDeleteAny) {
      throw new ForbiddenException(
        'Можно удалять только свои комментарии',
      );
    }

    await this.prisma.ticketComment.delete({ where: { id: commentId } });
  }

  // ============================================================
  // Служебное
  // ============================================================

  /**
   * Возвращает заявку без проверки прав.
   * Используется внутренними сервисами (уведомления, cron).
   */
  async getRaw(id: string) {
    return this.prisma.ticket.findUnique({
      where: { id },
      include: { priority: true, status: true },
    });
  }

  /**
   * Обновляет флаги просрочки. Используется cron-задачей.
   */
  async recalculateOverdueFlags(): Promise<number> {
    const now = new Date();

    // Реакция просрочена: дедлайн прошёл, а firstResponseAt не установлен
    const responseOverdue = await this.prisma.ticket.updateMany({
      where: {
        firstResponseAt: null,
        responseDueAt: { lt: now },
        isResponseOverdue: false,
        status: { isFinal: false },
      },
      data: { isResponseOverdue: true },
    });

    // Решение просрочено: дедлайн прошёл, closedAt не установлен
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
   * Возвращает список ID заявок с истекшим SLA (для уведомлений).
   * Используется cron-задачей.
   */
  async findNewlyOverdueTickets(): Promise<
    Array<{
      id: string;
      number: number;
      title: string;
      authorId: string;
      assigneeId: string | null;
      isResponseOverdue: boolean;
      isResolutionOverdue: boolean;
    }>
  > {
    const now = new Date();
    const fiveMinutesAgo = new Date(now.getTime() - 5 * 60 * 1000);

    // Заявки, у которых дедлайн истёк, но флаг ещё не установлен
    // (пересечение — только что стали просроченными)
    return this.prisma.$queryRaw`
      SELECT
        id, number, title,
        author_id AS "authorId",
        assignee_id AS "assigneeId",
        is_response_overdue AS "isResponseOverdue",
        is_resolution_overdue AS "isResolutionOverdue"
      FROM tickets t
      WHERE
        (t.first_response_at IS NULL AND t.response_due_at < ${now} AND t.response_due_at > ${fiveMinutesAgo})
        OR (t.closed_at IS NULL AND t.resolution_due_at < ${now} AND t.resolution_due_at > ${fiveMinutesAgo})
    `;
  }


  // ============================================================
  // Вспомогательные методы
  // ============================================================

  /**
   * Прибавляет часы к дате.
   */
  private addHours(date: Date, hours: number): Date {
    const result = new Date(date);
    result.setHours(result.getHours() + hours);
    return result;
  }

    /**
   * Уведомляет SUPPORT и админов о новой заявке.
   */
  private async notifySupportAboutNewTicket(ticket: {
    id: string;
    number: number;
    title: string;
    authorId: string;
  }): Promise<void> {
    // Получатели — все активные с правом tickets.view.all
    const recipients = await this.prisma.user.findMany({
      where: {
        isActive: true,
        roles: {
          some: {
            role: {
              permissions: {
                some: { permission: { name: 'tickets.view.all' } },
              },
            },
          },
        },
      },
      select: { id: true },
    });

    // Исключаем автора — он и так знает, что создал заявку
    const targetIds = recipients
      .map((r) => r.id)
      .filter((id) => id !== ticket.authorId);

    if (targetIds.length === 0) return;

    await this.notifications.notifyUsers(targetIds, {
      type: NotificationType.SYSTEM,
      title: `Новая заявка #${ticket.number}`,
      body: ticket.title,
      link: `/tickets-view.html?id=${ticket.id}`,
      metadata: {
        ticketId: ticket.id,
        ticketNumber: ticket.number,
      },
    });
  }

  // ============================================================
  // Справочники для фронтенда
  // ============================================================

  async getDictionaries() {
    const [statuses, priorities, categories] = await Promise.all([
      this.prisma.ticketStatus.findMany({
        where: { isActive: true },
        orderBy: { position: 'asc' },
      }),
      this.prisma.ticketPriority.findMany({
        where: { isActive: true },
        orderBy: { position: 'asc' },
      }),
      this.prisma.ticketCategory.findMany({
        where: { isActive: true },
        orderBy: { position: 'asc' },
      }),
    ]);

    return { statuses, priorities, categories };
  }

    // ============================================================
  // Админские методы: справочники
  // ============================================================

  // --- Категории ---

  async findAllCategories(includeInactive = false) {
    return this.prisma.ticketCategory.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: { _count: { select: { tickets: true } } },
    });
  }

  async createCategory(dto: {
    name: string;
    displayName: string;
    description?: string;
    position?: number;
    isActive?: boolean;
  }) {
    const existing = await this.prisma.ticketCategory.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Категория "${dto.name}" уже существует`);
    }

    return this.prisma.ticketCategory.create({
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

  async updateCategory(
    id: string,
    dto: {
      displayName?: string;
      description?: string;
      position?: number;
      isActive?: boolean;
    },
  ) {
    const category = await this.prisma.ticketCategory.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }

    return this.prisma.ticketCategory.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteCategory(id: string) {
    const category = await this.prisma.ticketCategory.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true } } },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }
    if (category.isSystem) {
      throw new ForbiddenException('Системную категорию нельзя удалить');
    }
    if (category._count.tickets > 0) {
      throw new ForbiddenException(
        `Нельзя удалить: в категории ${category._count.tickets} заявок`,
      );
    }

    await this.prisma.ticketCategory.delete({ where: { id } });
  }

  // --- Приоритеты ---

  async findAllPriorities(includeInactive = false) {
    return this.prisma.ticketPriority.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: { _count: { select: { tickets: true } } },
    });
  }

  async createPriority(dto: {
    name: string;
    displayName: string;
    description?: string;
    responseHours: number;
    resolutionHours: number;
    color?: string;
    position?: number;
    isActive?: boolean;
  }) {
    const existing = await this.prisma.ticketPriority.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Приоритет "${dto.name}" уже существует`);
    }

    return this.prisma.ticketPriority.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        responseHours: dto.responseHours,
        resolutionHours: dto.resolutionHours,
        color: dto.color ?? '#6c757d',
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
        isSystem: false,
      },
    });
  }

  async updatePriority(
    id: string,
    dto: {
      displayName?: string;
      description?: string;
      responseHours?: number;
      resolutionHours?: number;
      color?: string;
      position?: number;
      isActive?: boolean;
    },
  ) {
    const priority = await this.prisma.ticketPriority.findUnique({
      where: { id },
    });
    if (!priority) {
      throw new NotFoundException('Приоритет не найден');
    }

    return this.prisma.ticketPriority.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.responseHours !== undefined && {
          responseHours: dto.responseHours,
        }),
        ...(dto.resolutionHours !== undefined && {
          resolutionHours: dto.resolutionHours,
        }),
        ...(dto.color !== undefined && { color: dto.color }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deletePriority(id: string) {
    const priority = await this.prisma.ticketPriority.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true } } },
    });
    if (!priority) {
      throw new NotFoundException('Приоритет не найден');
    }
    if (priority.isSystem) {
      throw new ForbiddenException('Системный приоритет нельзя удалить');
    }
    if (priority._count.tickets > 0) {
      throw new ForbiddenException(
        `Нельзя удалить: приоритет используется в ${priority._count.tickets} заявках`,
      );
    }

    await this.prisma.ticketPriority.delete({ where: { id } });
  }

  // --- Статусы ---

  async findAllStatuses(includeInactive = false) {
    return this.prisma.ticketStatus.findMany({
      where: includeInactive ? {} : { isActive: true },
      orderBy: [{ position: 'asc' }, { displayName: 'asc' }],
      include: { _count: { select: { tickets: true } } },
    });
  }

  async createStatus(dto: {
    name: string;
    displayName: string;
    description?: string;
    position?: number;
    isActive?: boolean;
    isFinal?: boolean;
  }) {
    const existing = await this.prisma.ticketStatus.findUnique({
      where: { name: dto.name },
    });
    if (existing) {
      throw new BadRequestException(`Статус "${dto.name}" уже существует`);
    }

    return this.prisma.ticketStatus.create({
      data: {
        name: dto.name,
        displayName: dto.displayName,
        description: dto.description ?? null,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
        isFinal: dto.isFinal ?? false,
        isSystem: false,
      },
    });
  }

  async updateStatus(
    id: string,
    dto: {
      displayName?: string;
      description?: string;
      position?: number;
      isActive?: boolean;
      isFinal?: boolean;
    },
  ) {
    const status = await this.prisma.ticketStatus.findUnique({
      where: { id },
    });
    if (!status) {
      throw new NotFoundException('Статус не найден');
    }

    return this.prisma.ticketStatus.update({
      where: { id },
      data: {
        ...(dto.displayName !== undefined && { displayName: dto.displayName }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
        ...(dto.isFinal !== undefined && { isFinal: dto.isFinal }),
      },
    });
  }

  async deleteStatus(id: string) {
    const status = await this.prisma.ticketStatus.findUnique({
      where: { id },
      include: { _count: { select: { tickets: true } } },
    });
    if (!status) {
      throw new NotFoundException('Статус не найден');
    }
    if (status.isSystem) {
      throw new ForbiddenException('Системный статус нельзя удалить');
    }
    if (status._count.tickets > 0) {
      throw new ForbiddenException(
        `Нельзя удалить: статус используется в ${status._count.tickets} заявках`,
      );
    }

    await this.prisma.ticketStatus.delete({ where: { id } });
  }
}
