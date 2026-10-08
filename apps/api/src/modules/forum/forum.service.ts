import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { RbacService } from '../rbac/rbac.service';
import { CreateForumCategoryDto } from './dto/create-category.dto';
import { UpdateForumCategoryDto } from './dto/update-category.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { QueryTopicsDto } from './dto/query-topics.dto';
import { QueryPostsDto } from './dto/query-posts.dto';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationType } from '@prisma/client';


@Injectable()
export class ForumService {
  private readonly logger = new Logger(ForumService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly rbac: RbacService,
    private readonly notifications: NotificationsService,
  ) {}

  // ============================================================
  // Категории
  // ============================================================

  async findAllCategories() {
    return this.prisma.forumCategory.findMany({
      orderBy: [{ position: 'asc' }, { title: 'asc' }],
      include: {
        _count: {
          select: {
            topics: { where: { posts: { some: {} } } },
          },
        },
      },
    });
  }

  async findActiveCategories() {
    return this.prisma.forumCategory.findMany({
      where: { isActive: true },
      orderBy: [{ position: 'asc' }, { title: 'asc' }],
      include: {
        _count: { select: { topics: true } },
      },
    });
  }

  async findCategoryBySlug(slug: string) {
    const category = await this.prisma.forumCategory.findUnique({
      where: { slug },
      include: { _count: { select: { topics: true } } },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }
    return category;
  }

  async createCategory(dto: CreateForumCategoryDto) {
    const existing = await this.prisma.forumCategory.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new BadRequestException(`Категория со slug "${dto.slug}" уже существует`);
    }

    return this.prisma.forumCategory.create({
      data: {
        slug: dto.slug,
        title: dto.title,
        description: dto.description ?? null,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateCategory(id: string, dto: UpdateForumCategoryDto) {
    const category = await this.prisma.forumCategory.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }

    if (dto.slug && dto.slug !== category.slug) {
      const conflict = await this.prisma.forumCategory.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(`Категория со slug "${dto.slug}" уже существует`);
      }
    }

    return this.prisma.forumCategory.update({
      where: { id },
      data: {
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.description !== undefined && { description: dto.description }),
        ...(dto.position !== undefined && { position: dto.position }),
        ...(dto.isActive !== undefined && { isActive: dto.isActive }),
      },
    });
  }

  async deleteCategory(id: string) {
    const category = await this.prisma.forumCategory.findUnique({
      where: { id },
      include: { _count: { select: { topics: true } } },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }

    if (category._count.topics > 0) {
      throw new ForbiddenException(
        `Нельзя удалить категорию: в ней ${category._count.topics} тем. Сначала перенесите или удалите их.`,
      );
    }

    await this.prisma.forumCategory.delete({ where: { id } });
  }

  // ============================================================
  // Темы
  // ============================================================

  async findTopicsByCategory(
    categorySlug: string,
    query: QueryTopicsDto,
  ) {
    const category = await this.findCategoryBySlug(categorySlug);
    if (!category.isActive) {
      throw new NotFoundException('Категория не найдена');
    }

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {
      categoryId: category.id,
    };

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.forumTopic.findMany({
        where,
        skip,
        take: limit,
        orderBy: [
          { isPinned: 'desc' },
          { lastPostAt: 'desc' },
          { createdAt: 'desc' },
        ],
        include: {
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          lastPostAuthor: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      }),
      this.prisma.forumTopic.count({ where }),
    ]);

    return {
      category,
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findTopicBySlug(slug: string) {
    const topic = await this.prisma.forumTopic.findUnique({
      where: { slug },
      include: {
        category: true,
        author: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
    if (!topic) {
      throw new NotFoundException('Тема не найдена');
    }
    if (!topic.category.isActive) {
      throw new NotFoundException('Тема не найдена');
    }
    return topic;
  }

  async incrementTopicViews(id: string) {
    await this.prisma.forumTopic.update({
      where: { id },
      data: { viewsCount: { increment: 1 } },
    });
  }

  async createTopic(
    categorySlug: string,
    dto: CreateTopicDto,
    authorId: string,
  ) {
    const category = await this.findCategoryBySlug(categorySlug);
    if (!category.isActive) {
      throw new BadRequestException('Категория недоступна');
    }

    const slug = await this.generateTopicSlug(dto.title);

    // Транзакция: создаём тему, создаём первый пост, обновляем денормализацию
    return this.prisma.$transaction(async (tx) => {
      const topic = await tx.forumTopic.create({
        data: {
          categoryId: category.id,
          authorId,
          title: dto.title,
          slug,
        },
      });

      const post = await tx.forumPost.create({
        data: {
          topicId: topic.id,
          authorId,
          content: dto.content,
        },
      });

      return tx.forumTopic.update({
        where: { id: topic.id },
        data: {
          postsCount: 1,
          lastPostAt: post.createdAt,
          lastPostId: post.id,
          lastPostAuthorId: authorId,
        },
        include: {
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          category: true,
        },
      });
    });
  }

  async updateTopic(
    id: string,
    dto: UpdateTopicDto,
    userId: string,
    permissions: string[],
  ) {
    const topic = await this.prisma.forumTopic.findUnique({
      where: { id },
      include: { category: true },
    });
    if (!topic) {
      throw new NotFoundException('Тема не найдена');
    }

    const isAuthor = topic.authorId === userId;
    const canUpdateAny = permissions.includes('forum.topic.update.any');
    const canUpdateOwn = permissions.includes('forum.topic.update.own');

    // Автор может менять только title, модератор — всё
    const canChangeTitle = (isAuthor && canUpdateOwn) || canUpdateAny;
    const canChangeModeration = canUpdateAny;

    if (!canChangeTitle && !canChangeModeration) {
      throw new ForbiddenException('Недостаточно прав для редактирования темы');
    }

    if (topic.isLocked && !canUpdateAny) {
      throw new ForbiddenException('Тема закрыта для изменений');
    }

    return this.prisma.forumTopic.update({
      where: { id },
      data: {
        ...(dto.title !== undefined && canChangeTitle && { title: dto.title }),
        ...(dto.isPinned !== undefined &&
          canChangeModeration && { isPinned: dto.isPinned }),
        ...(dto.isLocked !== undefined &&
          canChangeModeration && { isLocked: dto.isLocked }),
      },
    });
  }

  async deleteTopic(
    id: string,
    userId: string,
    permissions: string[],
  ) {
    const topic = await this.prisma.forumTopic.findUnique({ where: { id } });
    if (!topic) {
      throw new NotFoundException('Тема не найдена');
    }

    const isAuthor = topic.authorId === userId;
    const canDeleteAny = permissions.includes('forum.topic.delete.any');
    const canDeleteOwn = permissions.includes('forum.topic.delete.own');

    if (!(canDeleteAny || (isAuthor && canDeleteOwn))) {
      throw new ForbiddenException('Недостаточно прав для удаления темы');
    }

    // Каскадно удалит посты через onDelete: Cascade
    await this.prisma.forumTopic.delete({ where: { id } });
  }

  // ============================================================
  // Посты
  // ============================================================

  async findPostsByTopic(topicSlug: string, query: QueryPostsDto) {
    const topic = await this.findTopicBySlug(topicSlug);

    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const [items, total] = await this.prisma.$transaction([
      this.prisma.forumPost.findMany({
        where: { topicId: topic.id },
        skip,
        take: limit,
        orderBy: { createdAt: 'asc' },
        include: {
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      }),
      this.prisma.forumPost.count({ where: { topicId: topic.id } }),
    ]);

    // Мягко удалённые посты показываем как «удалено», но контент прячем
    const sanitizedItems = items.map((p) =>
      p.isDeleted
        ? {
            ...p,
            content: '[Сообщение удалено]',
            author: null,
          }
        : p,
    );

    return {
      topic,
      items: sanitizedItems,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async createPost(topicSlug: string, dto: CreatePostDto, authorId: string) {
    const topic = await this.findTopicBySlug(topicSlug);

    if (topic.isLocked) {
      throw new ForbiddenException('Тема закрыта для новых сообщений');
    }

    const post = await this.prisma.$transaction(async (tx) => {
      const created = await tx.forumPost.create({
        data: {
          topicId: topic.id,
          authorId,
          content: dto.content,
        },
        include: {
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      });

      await tx.forumTopic.update({
        where: { id: topic.id },
        data: {
          postsCount: { increment: 1 },
          lastPostAt: created.createdAt,
          lastPostId: created.id,
          lastPostAuthorId: authorId,
        },
      });

      return created;
    });

    this.logger.log(
      `[createPost] CHECK: topic.authorId=${topic.authorId}, authorId=${authorId}, different=${topic.authorId !== authorId}`,
    );
    // Уведомляем автора темы (если он не сам отвечает)
    if (topic.authorId !== authorId) {
      this.logger.log(`[createPost] Creating notification for ${topic.authorId}`);

      try {
        const authorName =
          [post.author.firstName, post.author.lastName].filter(Boolean).join(' ') ||
          post.author.email;

        const shortBody =
          dto.content.length > 120 ? dto.content.slice(0, 120) + '…' : dto.content;

        await this.notifications.create({
          userId: topic.authorId,
          type: NotificationType.FORUM_REPLY,
          title: `${authorName} ответил в теме «${topic.title}»`,
          body: shortBody,
          link: `/forum-topic.html?slug=${topic.slug}`,
          metadata: {
            topicId: topic.id,
            topicSlug: topic.slug,
            postId: post.id,
            authorId,
          },
        });

        this.logger.log(`[createPost] Notification created successfully`);
      } catch (e) {
        this.logger.error(
          `[createPost] NOTIFICATION ERROR: ${e instanceof Error ? e.message : e}`,
          e instanceof Error ? e.stack : undefined,
        );
      }
    }

    this.logger.log(`createPost: topic.authorId=${topic.authorId}, authorId=${authorId}`);
    this.logger.log(`Условие: ${topic.authorId !== authorId}`);

    return post;
  }
  async updatePost(
    id: string,
    dto: UpdatePostDto,
    userId: string,
    permissions: string[],
  ) {
    const post = await this.prisma.forumPost.findUnique({ where: { id } });
    if (!post) {
      throw new NotFoundException('Сообщение не найдено');
    }

    if (post.isDeleted) {
      throw new BadRequestException('Сообщение уже удалено');
    }

    const isAuthor = post.authorId === userId;
    const canUpdateAny = permissions.includes('forum.post.update.any');
    const canUpdateOwn = permissions.includes('forum.post.update.own');

    if (!(canUpdateAny || (isAuthor && canUpdateOwn))) {
      throw new ForbiddenException('Недостаточно прав для редактирования');
    }

    return this.prisma.forumPost.update({
      where: { id },
      data: { content: dto.content },
      include: {
        author: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
  }

  async deletePost(
    id: string,
    userId: string,
    permissions: string[],
  ) {
    const post = await this.prisma.forumPost.findUnique({ where: { id } });
    if (!post) {
      throw new NotFoundException('Сообщение не найдено');
    }

    if (post.isDeleted) {
      return; // уже удалено — идемпотентно
    }

    const isAuthor = post.authorId === userId;
    const canDeleteAny = permissions.includes('forum.post.delete.any');
    const canDeleteOwn = permissions.includes('forum.post.delete.own');

    if (!(canDeleteAny || (isAuthor && canDeleteOwn))) {
      throw new ForbiddenException('Недостаточно прав для удаления');
    }

    await this.prisma.$transaction(async (tx) => {
      await tx.forumPost.update({
        where: { id },
        data: {
          isDeleted: true,
          deletedAt: new Date(),
          deletedById: userId,
        },
      });

      await tx.forumTopic.update({
        where: { id: post.topicId },
        data: { postsCount: { decrement: 1 } },
      });
    });
  }

  // ============================================================
  // Вспомогательные методы
  // ============================================================

  /**
   * Генерирует уникальный slug для темы на основе заголовка.
   * Транслитерация кириллицы + суффикс при коллизии.
   */
  private async generateTopicSlug(title: string): Promise<string> {
    const base = this.slugify(title) || 'topic';

    // Проверяем, свободен ли slug
    const existing = await this.prisma.forumTopic.findUnique({
      where: { slug: base },
    });
    if (!existing) return base;

    // Если занят — добавляем короткий суффикс
    for (let i = 2; i < 1000; i++) {
      const candidate = `${base}-${i}`;
      const conflict = await this.prisma.forumTopic.findUnique({
        where: { slug: candidate },
      });
      if (!conflict) return candidate;
    }

    // Fallback — случайный суффикс
    return `${base}-${Date.now().toString(36)}`;
  }

  private slugify(str: string): string {
    const map: Record<string, string> = {
      а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh',
      з: 'z', и: 'i', й: 'y', к: 'k', л: 'l', м: 'm', н: 'n', о: 'o',
      п: 'p', р: 'r', с: 's', т: 't', у: 'u', ф: 'f', х: 'h', ц: 'ts',
      ч: 'ch', ш: 'sh', щ: 'shch', ъ: '', ы: 'y', ь: '', э: 'e',
      ю: 'yu', я: 'ya',
    };

    return String(str)
      .toLowerCase()
      .split('')
      .map((ch) => map[ch] ?? ch)
      .join('')
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 80);
  }
}
