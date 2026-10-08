import {
  Injectable,
  NotFoundException,
  ForbiddenException,
  BadRequestException,
  Logger,
} from '@nestjs/common';
import { ListingStatus, NotificationType, Prisma } from '@prisma/client';
import { PrismaService } from '../../prisma/prisma.service';
import { CreateListingCategoryDto } from './dto/create-category.dto';
import { UpdateListingCategoryDto } from './dto/update-category.dto';
import { CreateListingDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ModerateListingDto } from './dto/moderate-listing.dto';
import { QueryListingsDto } from './dto/query-listings.dto';
import { QueryMyListingsDto } from './dto/query-my-listings.dto';
import { NotificationsService } from '../notifications/notifications.service';


@Injectable()
export class ClassifiedsService {
  private readonly logger = new Logger(ClassifiedsService.name);
  constructor(
  private readonly prisma: PrismaService,
  private readonly notifications: NotificationsService,
) {}

  // ============================================================
  // Категории
  // ============================================================

  async findAllCategories() {
    return this.prisma.listingCategory.findMany({
      orderBy: [{ position: 'asc' }, { title: 'asc' }],
      include: {
        _count: {
          select: {
            listings: { where: { status: ListingStatus.PUBLISHED } },
          },
        },
      },
    });
  }

  async findActiveCategories() {
    return this.prisma.listingCategory.findMany({
      where: { isActive: true },
      orderBy: [{ position: 'asc' }, { title: 'asc' }],
      include: {
        _count: {
          select: {
            listings: { where: { status: ListingStatus.PUBLISHED } },
          },
        },
      },
    });
  }

  async findCategoryBySlug(slug: string) {
    const category = await this.prisma.listingCategory.findUnique({
      where: { slug },
      include: {
        _count: {
          select: {
            listings: { where: { status: ListingStatus.PUBLISHED } },
          },
        },
      },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }
    return category;
  }

  async createCategory(dto: CreateListingCategoryDto) {
    const existing = await this.prisma.listingCategory.findUnique({
      where: { slug: dto.slug },
    });
    if (existing) {
      throw new BadRequestException(
        `Категория со slug "${dto.slug}" уже существует`,
      );
    }

    return this.prisma.listingCategory.create({
      data: {
        slug: dto.slug,
        title: dto.title,
        description: dto.description ?? null,
        position: dto.position ?? 0,
        isActive: dto.isActive ?? true,
      },
    });
  }

  async updateCategory(id: string, dto: UpdateListingCategoryDto) {
    const category = await this.prisma.listingCategory.findUnique({
      where: { id },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }

    if (dto.slug && dto.slug !== category.slug) {
      const conflict = await this.prisma.listingCategory.findUnique({
        where: { slug: dto.slug },
      });
      if (conflict) {
        throw new BadRequestException(
          `Категория со slug "${dto.slug}" уже существует`,
        );
      }
    }

    return this.prisma.listingCategory.update({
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
    const category = await this.prisma.listingCategory.findUnique({
      where: { id },
      include: { _count: { select: { listings: true } } },
    });
    if (!category) {
      throw new NotFoundException('Категория не найдена');
    }

    if (category._count.listings > 0) {
      throw new ForbiddenException(
        `Нельзя удалить категорию: в ней ${category._count.listings} объявлений. Сначала перенесите или удалите их.`,
      );
    }

    await this.prisma.listingCategory.delete({ where: { id } });
  }

  // ============================================================
  // Объявления — публичные методы
  // ============================================================

  async findPublished(query: QueryListingsDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ListingWhereInput = {
      status: ListingStatus.PUBLISHED,
    };

    // Фильтр по категории
    if (query.categorySlug) {
      where.category = { slug: query.categorySlug };
    }

    // Поиск
    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    // Фильтр по цене
    if (query.priceMin !== undefined || query.priceMax !== undefined) {
      const priceFilter: Prisma.DecimalNullableFilter = {};
      if (query.priceMin !== undefined) {
        priceFilter.gte = new Prisma.Decimal(query.priceMin);
      }
      if (query.priceMax !== undefined) {
        priceFilter.lte = new Prisma.Decimal(query.priceMax);
      }
      where.price = priceFilter;
    }

    // Сортировка
    let orderBy: Prisma.ListingOrderByWithRelationInput[] = [
      { publishedAt: 'desc' },
    ];
    switch (query.sort) {
      case 'oldest':
        orderBy = [{ publishedAt: 'asc' }];
        break;
      case 'price_asc':
        orderBy = [{ price: 'asc' }, { publishedAt: 'desc' }];
        break;
      case 'price_desc':
        orderBy = [{ price: 'desc' }, { publishedAt: 'desc' }];
        break;
      case 'popular':
        orderBy = [{ viewsCount: 'desc' }, { publishedAt: 'desc' }];
        break;
      default:
        // newest — уже установлено
        break;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({
        where,
        skip,
        take: limit,
        orderBy,
        include: {
          category: { select: { id: true, slug: true, title: true } },
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          images: {
            orderBy: { position: 'asc' },
            take: 1, // для превью берём только первое изображение
          },
        },
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findPublishedBySlug(slug: string) {
    const listing = await this.prisma.listing.findFirst({
      where: { slug, status: ListingStatus.PUBLISHED },
      include: {
        category: { select: { id: true, slug: true, title: true } },
        author: {
          select: { id: true, email: true, firstName: true, lastName: true },
        },
        images: { orderBy: { position: 'asc' } },
      },
    });

    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }

    // Увеличиваем счётчик просмотров асинхронно
    void this.prisma.listing
      .update({
        where: { id: listing.id },
        data: { viewsCount: { increment: 1 } },
      })
      .catch(() => {
        // игнорируем ошибку
      });

    return listing;
  }

  // ============================================================
  // Свои объявления
  // ============================================================

  async findMyListings(userId: string, query: QueryMyListingsDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ListingWhereInput = { authorId: userId };
    if (query.status) {
      where.status = query.status;
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          category: { select: { id: true, slug: true, title: true } },
          images: {
            orderBy: { position: 'asc' },
            take: 1,
          },
          _count: { select: { images: true } },
        },
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  async findMyListingById(id: string, userId: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        category: true,
        images: { orderBy: { position: 'asc' } },
      },
    });

    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }

    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }

    return listing;
  }

  // ============================================================
  // Админские методы — список всех объявлений
  // ============================================================

  async findAllAdmin(query: QueryListingsDto) {
    const page = Math.max(1, query.page ?? 1);
    const limit = Math.min(100, Math.max(1, query.limit ?? 20));
    const skip = (page - 1) * limit;

    const where: Prisma.ListingWhereInput = {};

    if (query.status) {
      where.status = query.status;
    }

    if (query.categorySlug) {
      where.category = { slug: query.categorySlug };
    }

    if (query.search) {
      where.OR = [
        { title: { contains: query.search, mode: 'insensitive' } },
        { description: { contains: query.search, mode: 'insensitive' } },
      ];
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.listing.findMany({
        where,
        skip,
        take: limit,
        orderBy: { createdAt: 'desc' },
        include: {
          category: { select: { id: true, slug: true, title: true } },
          author: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          moderatedBy: {
            select: { id: true, email: true, firstName: true, lastName: true },
          },
          _count: { select: { images: true } },
        },
      }),
      this.prisma.listing.count({ where }),
    ]);

    return {
      items,
      total,
      page,
      limit,
      pages: Math.ceil(total / limit),
    };
  }

  // ============================================================
  // CRUD объявлений
  // ============================================================

  async createListing(dto: CreateListingDto, authorId: string) {
    const slug = await this.generateListingSlug(dto.title);

    // Подставляем контакты из профиля, если не указаны
    const user = await this.prisma.user.findUnique({
      where: { id: authorId },
      select: { phoneNumber: true, email: true, address: true },
    });

    const contactPhone = dto.contactPhone ?? user?.phoneNumber ?? null;
    const contactEmail = dto.contactEmail ?? user?.email ?? null;
    const location =
      dto.location ??
      (user?.address
        ? [user.address.locality, user.address.region]
            .filter(Boolean)
            .join(', ')
        : null);

    return this.prisma.listing.create({
      data: {
        categoryId: dto.categoryId,
        authorId,
        title: dto.title,
        slug,
        description: dto.description,
        price:
          dto.price !== undefined ? new Prisma.Decimal(dto.price) : null,
        currency: dto.currency ?? 'RUB',
        contactPhone,
        contactEmail,
        location,
        status: ListingStatus.DRAFT,
      },
      include: {
        category: true,
        images: { orderBy: { position: 'asc' } },
      },
    });
  }

    async updateListing(
    id: string,
    dto: UpdateListingDto,
    userId: string,
    permissions: string[],
  ) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }

    const isAuthor = listing.authorId === userId;
    const canUpdateAny = permissions.includes('classifieds.update.any');
    const canUpdateOwn = permissions.includes('classifieds.update.own');

    if (!(canUpdateAny || (isAuthor && canUpdateOwn))) {
      throw new ForbiddenException('Недостаточно прав для редактирования');
    }

    // После публикации автор может менять только цену, описание, контакты
    // (заголовок и категория блокируются, чтобы не путать модерацию)
    const isPublishedOrPending =
      listing.status === ListingStatus.PUBLISHED ||
      listing.status === ListingStatus.PENDING;

    const canChangeTitleAndCategory = canUpdateAny || !isPublishedOrPending;

    // Если меняется заголовок, генерируем новый slug
    let newSlug: string | undefined;
    if (
      dto.title !== undefined &&
      canChangeTitleAndCategory &&
      dto.title !== listing.title
    ) {
      newSlug = await this.generateListingSlug(dto.title);
    }

    return this.prisma.listing.update({
      where: { id },
      data: {
        ...(dto.title !== undefined &&
          canChangeTitleAndCategory && { title: dto.title }),
        ...(newSlug && { slug: newSlug }),
        ...(dto.categoryId !== undefined &&
          canChangeTitleAndCategory && { categoryId: dto.categoryId }),
        ...(dto.description !== undefined && {
          description: dto.description,
        }),
        ...(dto.price !== undefined && {
          price: dto.price === null ? null : new Prisma.Decimal(dto.price),
        }),
        ...(dto.currency !== undefined && { currency: dto.currency }),
        ...(dto.contactPhone !== undefined && {
          contactPhone: dto.contactPhone,
        }),
        ...(dto.contactEmail !== undefined && {
          contactEmail: dto.contactEmail,
        }),
        ...(dto.location !== undefined && { location: dto.location }),
      },
      include: {
        category: true,
        images: { orderBy: { position: 'asc' } },
      },
    });
  }

    async deleteListing(
    id: string,
    userId: string,
    permissions: string[],
  ) {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: { images: true },
    });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }

    const isAuthor = listing.authorId === userId;
    const canDeleteAny = permissions.includes('classifieds.delete.any');
    const canDeleteOwn = permissions.includes('classifieds.delete.own');

    if (!(canDeleteAny || (isAuthor && canDeleteOwn))) {
      throw new ForbiddenException('Недостаточно прав для удаления');
    }

    // Возвращаем имена файлов, чтобы контроллер удалил их с диска
    const filenames = listing.images.map((img) => img.filename);

    // Каскадно удалит записи ListingImage через onDelete: Cascade
    await this.prisma.listing.delete({ where: { id } });

    return { filenames };
  }

    async submitForModeration(id: string, userId: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }
    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }

    if (
      listing.status !== ListingStatus.DRAFT &&
      listing.status !== ListingStatus.REJECTED
    ) {
      throw new BadRequestException(
        'Отправить на модерацию можно только черновик или отклонённое объявление',
      );
    }

    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.PENDING },
    });
  }

async moderateListing(
  id: string,
  dto: ModerateListingDto,
  moderatorId: string,
) {
  const listing = await this.prisma.listing.findUnique({ where: { id } });
  if (!listing) {
    throw new NotFoundException('Объявление не найдено');
  }

  if (listing.status !== ListingStatus.PENDING) {
    throw new BadRequestException(
      'Модерировать можно только объявления на проверке',
    );
  }

  const allowed: ListingStatus[] = [
    ListingStatus.PUBLISHED,
    ListingStatus.REJECTED,
  ];
  if (!allowed.includes(dto.status)) {
    throw new BadRequestException(
      'Модератор может установить только PUBLISHED или REJECTED',
    );
  }

  const data: Prisma.ListingUpdateInput = {
    status: dto.status,
    moderatedAt: new Date(),
    moderatedBy: { connect: { id: moderatorId } },
    moderationNote: dto.moderationNote ?? null,
  };

  if (dto.status === ListingStatus.PUBLISHED) {
    data.publishedAt = listing.publishedAt ?? new Date();
    const expires = new Date();
    expires.setDate(expires.getDate() + 60);
    data.expiresAt = expires;
  }

  const updated = await this.prisma.listing.update({
    where: { id },
    data,
    include: {
      category: true,
      author: {
        select: { id: true, email: true, firstName: true, lastName: true },
      },
    },
  });

  // Уведомляем автора (если модератор — не сам автор)
  if (updated.authorId !== moderatorId) {
    try {
      const isApproved = dto.status === ListingStatus.PUBLISHED;

      const title = isApproved
        ? `Объявление «${updated.title}» одобрено`
        : `Объявление «${updated.title}» отклонено`;

      const body = isApproved
        ? 'Ваше объявление опубликовано и доступно другим пользователям.'
        : dto.moderationNote
          ? `Причина: ${dto.moderationNote}`
          : 'Модератор отклонил объявление без указания причины.';

      await this.notifications.create({
        userId: updated.authorId,
        type: isApproved
          ? NotificationType.LISTING_APPROVED
          : NotificationType.LISTING_REJECTED,
        title,
        body,
        link: isApproved
          ? `/classifieds-listing.html?slug=${updated.slug}`
          : `/my-listings-edit.html?id=${updated.id}`,
        metadata: {
          listingId: updated.id,
          listingSlug: updated.slug,
          moderatorId,
          moderationNote: dto.moderationNote ?? null,
        },
      });
    } catch (e) {
      this.logger.error(
        `Не удалось создать уведомление объявления: ${e instanceof Error ? e.message : e}`,
        e instanceof Error ? e.stack : undefined,
      );
    }
  }

  return updated;
}

    async markAsSold(id: string, userId: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }
    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }
    if (listing.status !== ListingStatus.PUBLISHED) {
      throw new BadRequestException('Продать можно только опубликованное объявление');
    }

    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.SOLD },
    });
  }

  async archiveListing(id: string, userId: string) {
    const listing = await this.prisma.listing.findUnique({ where: { id } });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }
    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }

    return this.prisma.listing.update({
      where: { id },
      data: { status: ListingStatus.ARCHIVED },
    });
  }

    // ============================================================
  // Изображения объявлений
  // ============================================================

  async addImage(
    listingId: string,
    userId: string,
    file: {
      filename: string;
      originalname: string;
      mimetype: string;
      size: number;
    },
  ) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: { _count: { select: { images: true } } },
    });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }
    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }

    if (listing._count.images >= 10) {
      throw new BadRequestException('Максимум 10 изображений на объявление');
    }

    return this.prisma.listingImage.create({
      data: {
        listingId,
        filename: file.filename,
        originalName: file.originalname,
        mimeType: file.mimetype,
        size: file.size,
        position: listing._count.images, // в конец
      },
    });
  }

  async removeImage(
    imageId: string,
    userId: string,
    permissions: string[],
  ) {
    const image = await this.prisma.listingImage.findUnique({
      where: { id: imageId },
      include: { listing: true },
    });
    if (!image) {
      throw new NotFoundException('Изображение не найдено');
    }

    const isAuthor = image.listing.authorId === userId;
    const canUpdateAny = permissions.includes('classifieds.update.any');

    if (!(canUpdateAny || isAuthor)) {
      throw new ForbiddenException('Недостаточно прав');
    }

    await this.prisma.listingImage.delete({ where: { id: imageId } });

    return { filename: image.filename };
  }

  async reorderImages(
    listingId: string,
    userId: string,
    imageIds: string[],
  ) {
    const listing = await this.prisma.listing.findUnique({
      where: { id: listingId },
      include: { images: true },
    });
    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }
    if (listing.authorId !== userId) {
      throw new ForbiddenException('Это не ваше объявление');
    }

    // Проверяем, что все imageIds принадлежат этому объявлению
    const existingIds = new Set(listing.images.map((i) => i.id));
    for (const id of imageIds) {
      if (!existingIds.has(id)) {
        throw new BadRequestException(
          `Изображение ${id} не принадлежит этому объявлению`,
        );
      }
    }

    // Транзакция: обновляем position для каждого
    await this.prisma.$transaction(
      imageIds.map((id, idx) =>
        this.prisma.listingImage.update({
          where: { id },
          data: { position: idx },
        }),
      ),
    );


  }



  // ============================================================
  // Вспомогательные методы
  // ============================================================

  /**
   * Генерирует уникальный slug для объявления на основе заголовка.
   * Транслитерация кириллицы + суффикс при коллизии.
   */
  protected async generateListingSlug(title: string): Promise<string> {
    const base = this.slugify(title) || 'listing';

    const existing = await this.prisma.listing.findUnique({
      where: { slug: base },
    });
    if (!existing) return base;

    for (let i = 2; i < 1000; i++) {
      const candidate = `${base}-${i}`;
      const conflict = await this.prisma.listing.findUnique({
        where: { slug: candidate },
      });
      if (!conflict) return candidate;
    }

    return `${base}-${Date.now().toString(36)}`;
  }

  protected slugify(str: string): string {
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

    /**
   * Возвращает любое объявление по id — для администраторов/модераторов.
   * Авторство не проверяется.
   */
  async findAnyById(id: string) {
    const listing = await this.prisma.listing.findUnique({
      where: { id },
      include: {
        category: true,
        author: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        moderatedBy: {
          select: {
            id: true,
            email: true,
            firstName: true,
            lastName: true,
          },
        },
        images: { orderBy: { position: 'asc' } },
      },
    });

    if (!listing) {
      throw new NotFoundException('Объявление не найдено');
    }

    return listing;
  }

}
