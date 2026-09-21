import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { PageStatus } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreatePageDto } from './dto/create-page.dto';
import { UpdatePageDto } from './dto/update-page.dto';
import { QueryPagesDto } from './dto/query-pages.dto';

@Injectable()
export class PagesService {
  constructor(private readonly prisma: PrismaService) {}

  // ============================================================
  // Публичные методы
  // ============================================================

  /**
   * Возвращает опубликованную страницу по slug.
   * Если страница черновик или архив — 404.
   */
  async findPublishedBySlug(slug: string) {
    const page = await this.prisma.page.findFirst({
      where: { slug, status: PageStatus.PUBLISHED },
    });
    if (!page) {
      throw new NotFoundException('Страница не найдена');
    }
    return page;
  }

  /**
   * Список опубликованных страниц (для карты сайта, навигации).
   */
  async findAllPublished() {
    return this.prisma.page.findMany({
      where: { status: PageStatus.PUBLISHED },
      select: {
        slug: true,
        title: true,
        excerpt: true,
        publishedAt: true,
        updatedAt: true,
      },
      orderBy: { publishedAt: 'desc' },
    });
  }

  // ============================================================
  // Админские методы
  // ============================================================

  async findAll(query: QueryPagesDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Record<string, unknown> = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { slug: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.page.findMany({
        where,
        skip,
        take: limit,
        orderBy: { updatedAt: 'desc' },
        include: {
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
        },
      }),
      this.prisma.page.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findById(id: string) {
    const page = await this.prisma.page.findUnique({
      where: { id },
      include: {
        author: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
      },
    });
    if (!page) {
      throw new NotFoundException('Страница не найдена');
    }
    return page;
  }

  async create(dto: CreatePageDto, authorId: string) {
    const existing = await this.prisma.page.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new ConflictException(`Страница со slug "${dto.slug}" уже существует`);
    }

    const publishedAt =
      dto.publishedAt
        ? new Date(dto.publishedAt)
        : dto.status === PageStatus.PUBLISHED
          ? new Date()
          : null;

    return this.prisma.page.create({
      data: {
        slug: dto.slug,
        title: dto.title,
        content: dto.content,
        excerpt: dto.excerpt ?? null,
        status: dto.status ?? PageStatus.DRAFT,
        metaTitle: dto.metaTitle ?? null,
        metaDescription: dto.metaDescription ?? null,
        ogImage: dto.ogImage ?? null,
        publishedAt,
        authorId,
      },
    });
  }

  async update(id: string, dto: UpdatePageDto) {
    const existing = await this.findById(id);

    // Проверка уникальности slug при смене
    if (dto.slug && dto.slug !== existing.slug) {
      const conflict = await this.prisma.page.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new ConflictException(
          `Страница со slug "${dto.slug}" уже существует`,
        );
      }
    }

    // Логика publishedAt
    let publishedAt = existing.publishedAt;
    if (dto.status === PageStatus.PUBLISHED && !existing.publishedAt) {
      publishedAt = new Date();
    } else if (dto.publishedAt) {
      publishedAt = new Date(dto.publishedAt);
    } else if (dto.status && dto.status !== PageStatus.PUBLISHED) {
      // уводим из публикации — оставляем publishedAt как исторический факт
    }

    return this.prisma.page.update({
      where: { id },
      data: {
        ...(dto.slug !== undefined && { slug: dto.slug }),
        ...(dto.title !== undefined && { title: dto.title }),
        ...(dto.content !== undefined && { content: dto.content }),
        ...(dto.excerpt !== undefined && { excerpt: dto.excerpt }),
        ...(dto.status !== undefined && { status: dto.status }),
        ...(dto.metaTitle !== undefined && { metaTitle: dto.metaTitle }),
        ...(dto.metaDescription !== undefined && {
          metaDescription: dto.metaDescription,
        }),
        ...(dto.ogImage !== undefined && { ogImage: dto.ogImage }),
        publishedAt,
      },
    });
  }

  async remove(id: string) {
    await this.findById(id);
    await this.prisma.page.delete({ where: { id } });
  }
}
