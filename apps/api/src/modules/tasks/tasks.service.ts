import { Injectable, NotFoundException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { MoveTaskDto } from './dto/move-task.dto';

@Injectable()
export class TasksService {
  constructor(private readonly prisma: PrismaService) {}

  async getBoards() {
    return this.prisma.taskBoard.findMany({
      where: { isActive: true },
      include: {
        _count: { select: { tasks: true } },
        columns: {
          orderBy: { order: 'asc' },
          include: {
            tasks: { orderBy: { order: 'asc' } },
          },
        },
      },
      orderBy: { createdAt: 'asc' },
    });
  }

  async getBoard(id: string) {
    const board = await this.prisma.taskBoard.findUnique({
      where: { id },
      include: {
        columns: {
          orderBy: { order: 'asc' },
          include: { tasks: { orderBy: { order: 'asc' } } },
        },
      },
    });
    if (!board) throw new NotFoundException('Доска не найдена');
    return board;
  }

  async createTask(userId: string, dto: CreateTaskDto) {
    // Получаем максимальный order в колонке
    const maxOrderTask = await this.prisma.task.findFirst({
      where: { columnId: dto.columnId },
      orderBy: { order: 'desc' },
    });
    const order = (maxOrderTask?.order ?? -1) + 1;

    return this.prisma.task.create({
      data: {
        ...dto,
        authorId: userId,
        order,
        startDate: dto.startDate ? new Date(dto.startDate) : null,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : null,
      },
    });
  }

  async updateTask(id: string, userId: string, canUpdateAny: boolean, dto: UpdateTaskDto) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Задача не найдена');
    if (!canUpdateAny && task.authorId !== userId && task.assigneeId !== userId) {
      throw new ForbiddenException('Нет прав на редактирование');
    }
    return this.prisma.task.update({
      where: { id },
      data: {
        ...dto,
        startDate: dto.startDate ? new Date(dto.startDate) : undefined,
        dueDate: dto.dueDate ? new Date(dto.dueDate) : undefined,
      },
    });
  }

  async moveTask(
    id: string,
    userId: string,
    canUpdateAny: boolean,
    dto: MoveTaskDto,
  ) {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) throw new NotFoundException('Задача не найдена');

    // Reader (без tasks.update.any, не создатель, не assignee) — 403
    if (
      !canUpdateAny &&
      task.authorId !== userId &&
      task.assigneeId !== userId
    ) {
      throw new ForbiddenException('Нет прав на перемещение задачи');
    }

    const column = await this.prisma.taskColumn.findUnique({
      where: { id: dto.toColumnId },
    });

    return this.prisma.task.update({
      where: { id },
      data: {
        columnId: dto.toColumnId,
        order: dto.newOrder,
        completedAt: column?.isDone ? new Date() : null,
      },
    });
  }

  async getStats() {
  const tasks = await this.prisma.task.findMany({
    include: {
      column: { select: { isDone: true } },
      assignee: { select: { id: true, firstName: true, lastName: true, email: true } },
    },
  });

  const now = new Date();
  const byStatus = { TODO: 0, DONE: 0 };
  const byPriority: Record<string, number> = { LOW: 0, MEDIUM: 0, HIGH: 0, CRITICAL: 0 };
  const byAssignee: Record<string, { name: string; count: number }> = {};
  const timeline: Record<string, number> = {};
  let overdue = 0;

  for (const t of tasks) {
    if (t.column.isDone) byStatus.DONE++;
    else byStatus.TODO++;

    if (t.priority) byPriority[t.priority] = (byPriority[t.priority] ?? 0) + 1;

    if (t.assignee) {
      const key = t.assignee.id;
      const name = [t.assignee.firstName, t.assignee.lastName].filter(Boolean).join(' ') || t.assignee.email;
      if (!byAssignee[key]) byAssignee[key] = { name, count: 0 };
      byAssignee[key].count++;
    }

    if (t.completedAt) {
      const day = t.completedAt.toISOString().slice(0, 10);
      timeline[day] = (timeline[day] ?? 0) + 1;
    }

    if (t.dueDate && t.dueDate < now && !t.column.isDone) overdue++;
  }

  const timelineArr = Object.entries(timeline)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, count]) => ({ date, count }));

  return {
    byStatus: [
      { name: 'В процессе', value: byStatus.TODO },
      { name: 'Готово', value: byStatus.DONE },
    ],
    byPriority: Object.entries(byPriority).map(([name, value]) => ({ name, value })),
    byAssignee: Object.values(byAssignee),
    timeline: timelineArr,
    overdue,
    total: tasks.length,
  };
}
}
