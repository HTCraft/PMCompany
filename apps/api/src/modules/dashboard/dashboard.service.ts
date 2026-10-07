import { Injectable } from '@nestjs/common';
import { ListingStatus, NotificationType } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class DashboardService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Возвращает всю статистику дашборда одним запросом.
   */
  async getStats(days: number = 30) {
    const since = new Date();
    since.setDate(since.getDate() - days);

    const [
      counters,
      registrationsSeries,
      ticketsSeries,
      listingsSeries,
      chatSeries,
      recentUsers,
      recentTickets,
      recentListings,
    ] = await Promise.all([
      this.getCounters(),
      this.getRegistrationsSeries(since),
      this.getTicketsSeries(since),
      this.getListingsSeries(since),
      this.getChatSeries(since),
      this.getRecentUsers(),
      this.getRecentTickets(),
      this.getRecentListings(),
    ]);

    return {
      counters,
      charts: {
        registrations: registrationsSeries,
        tickets: ticketsSeries,
        listings: listingsSeries,
        chat: chatSeries,
      },
      recent: {
        users: recentUsers,
        tickets: recentTickets,
        listings: recentListings,
      },
    };
  }

  // ============================================================
  // Счётчики
  // ============================================================

  private async getCounters() {
    const [
      usersTotal,
      usersActive,
      usersBlocked,
      listingsPublished,
      listingsPending,
      listingsDraft,
      ticketsOpen,
      ticketsOverdue,
      ticketsClosedLast30,
      forumTopics,
      forumPosts,
      chatMessagesLast24h,
      companiesCount,
      unitsCount,
      employeesCount,
    ] = await Promise.all([
      // Пользователи
      this.prisma.user.count(),
      this.prisma.user.count({ where: { isActive: true } }),
      this.prisma.user.count({ where: { isActive: false } }),

      // Объявления
      this.prisma.listing.count({
        where: { status: ListingStatus.PUBLISHED },
      }),
      this.prisma.listing.count({
        where: { status: ListingStatus.PENDING },
      }),
      this.prisma.listing.count({
        where: { status: ListingStatus.DRAFT },
      }),

      // Заявки
      this.prisma.ticket.count({
        where: { status: { isFinal: false } },
      }),
      this.prisma.ticket.count({
        where: {
          status: { isFinal: false },
          isResolutionOverdue: true,
        },
      }),
      this.prisma.ticket.count({
        where: {
          closedAt: {
            gte: new Date(Date.now() - 30 * 24 * 60 * 60 * 1000),
          },
        },
      }),

      // Форум
      this.prisma.forumTopic.count(),
      this.prisma.forumPost.count(),

      // Чат
      this.prisma.chatMessage.count({
        where: {
          createdAt: {
            gte: new Date(Date.now() - 24 * 60 * 60 * 1000),
          },
          isDeleted: false,
        },
      }),

      // Оргструктура
      this.prisma.organizationUnit.count({
        where: { parentId: null },
      }),
      this.prisma.organizationUnit.count(),
      this.prisma.userOrganizationUnit.count(),
    ]);

    return {
      users: {
        total: usersTotal,
        active: usersActive,
        blocked: usersBlocked,
      },
      listings: {
        published: listingsPublished,
        pending: listingsPending,
        draft: listingsDraft,
      },
      tickets: {
        open: ticketsOpen,
        overdue: ticketsOverdue,
        closedLast30: ticketsClosedLast30,
      },
      forum: {
        topics: forumTopics,
        posts: forumPosts,
      },
      chat: {
        messagesLast24h: chatMessagesLast24h,
      },
      organizations: {
        companies: companiesCount,
        units: unitsCount,
        employees: employeesCount,
      },
    };
  }

  // ============================================================
  // Графики
  // ============================================================

  /**
   * Серия регистраций по дням.
   */
  private async getRegistrationsSeries(since: Date) {
    const rows = await this.prisma.$queryRaw<
      Array<{ date: Date; count: bigint }>
    >`
      SELECT
        DATE(created_at) AS date,
        COUNT(*)::bigint AS count
      FROM users
      WHERE created_at >= ${since}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return this.fillDateGaps(rows, since);
  }

  private async getTicketsSeries(since: Date) {
    const rows = await this.prisma.$queryRaw<
      Array<{ date: Date; count: bigint }>
    >`
      SELECT
        DATE(created_at) AS date,
        COUNT(*)::bigint AS count
      FROM tickets
      WHERE created_at >= ${since}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return this.fillDateGaps(rows, since);
  }

  private async getListingsSeries(since: Date) {
    const rows = await this.prisma.$queryRaw<
      Array<{ date: Date; count: bigint }>
    >`
      SELECT
        DATE(created_at) AS date,
        COUNT(*)::bigint AS count
      FROM listings
      WHERE created_at >= ${since}
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return this.fillDateGaps(rows, since);
  }

  private async getChatSeries(since: Date) {
    const rows = await this.prisma.$queryRaw<
      Array<{ date: Date; count: bigint }>
    >`
      SELECT
        DATE(created_at) AS date,
        COUNT(*)::bigint AS count
      FROM chat_messages
      WHERE created_at >= ${since} AND is_deleted = false
      GROUP BY DATE(created_at)
      ORDER BY date ASC
    `;

    return this.fillDateGaps(rows, since);
  }

  /**
   * Заполняет пропущенные дни нулями.
   */
  private fillDateGaps(
    rows: Array<{ date: Date; count: bigint }>,
    since: Date,
  ): Array<{ date: string; count: number }> {
    const map = new Map<string, number>();

    for (const row of rows) {
      const dateKey = this.formatDate(row.date);
      map.set(dateKey, Number(row.count));
    }

    const result: Array<{ date: string; count: number }> = [];
    const cursor = new Date(since);
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    while (cursor <= today) {
      const key = this.formatDate(cursor);
      result.push({ date: key, count: map.get(key) ?? 0 });
      cursor.setDate(cursor.getDate() + 1);
    }

    return result;
  }

  private formatDate(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  // ============================================================
  // Последние события
  // ============================================================

  private async getRecentUsers() {
    return this.prisma.user.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        email: true,
        firstName: true,
        lastName: true,
        avatarSmall: true,
        isActive: true,
        createdAt: true,
      },
    });
  }

  private async getRecentTickets() {
    return this.prisma.ticket.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        number: true,
        title: true,
        createdAt: true,
        status: {
          select: { name: true, displayName: true },
        },
        priority: {
          select: { name: true, displayName: true, color: true },
        },
        author: {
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

  private async getRecentListings() {
    return this.prisma.listing.findMany({
      take: 5,
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        title: true,
        status: true,
        createdAt: true,
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        category: {
          select: { title: true },
        },
      },
    });
  }
}
