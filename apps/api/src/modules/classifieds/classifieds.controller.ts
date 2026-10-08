import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { ClassifiedsService } from './classifieds.service';
import { RbacService } from '../rbac/rbac.service';
import { CreateListingCategoryDto } from './dto/create-category.dto';
import { UpdateListingCategoryDto } from './dto/update-category.dto';
import { CreateListingDto } from './dto/create-listing.dto';
import { UpdateListingDto } from './dto/update-listing.dto';
import { ModerateListingDto } from './dto/moderate-listing.dto';
import { QueryListingsDto } from './dto/query-listings.dto';
import { QueryMyListingsDto } from './dto/query-my-listings.dto';
import { ReorderImagesDto } from './dto/reorder-images.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { imageMulterOptions } from './upload.config';

@ApiTags('Classifieds')
@Controller('classifieds')
export class ClassifiedsController {
  constructor(
    private readonly classifieds: ClassifiedsService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Категории — публичные
  // ============================================================

  @Public()
  @Get('categories')
  findActiveCategories() {
    return this.classifieds.findActiveCategories();
  }

  @Public()
  @Get('categories/:slug')
  findCategory(@Param('slug') slug: string) {
    return this.classifieds.findCategoryBySlug(slug);
  }

  // ============================================================
  // Категории — админские
  // ============================================================

  @ApiBearerAuth()
  @Get('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  findAllCategories() {
    return this.classifieds.findAllCategories();
  }

  @ApiBearerAuth()
  @Post('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  createCategory(@Body() dto: CreateListingCategoryDto) {
    return this.classifieds.createCategory(dto);
  }

  @ApiBearerAuth()
  @Patch('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  updateCategory(@Param('id') id: string, @Body() dto: UpdateListingCategoryDto) {
    return this.classifieds.updateCategory(id, dto);
  }

  @ApiBearerAuth()
  @Delete('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(@Param('id') id: string) {
    await this.classifieds.deleteCategory(id);
  }

  // ============================================================
  // Объявления — публичные
  // ============================================================

  @Public()
  @Get()
  findPublished(@Query() query: QueryListingsDto) {
    return this.classifieds.findPublished(query);
  }

  @Public()
  @Get('by-slug/:slug')
  findPublishedBySlug(@Param('slug') slug: string) {
    return this.classifieds.findPublishedBySlug(slug);
  }

  // ============================================================
  // Свои объявления — защищённые
  // ============================================================

  @ApiBearerAuth()
  @Get('my')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.view')
  findMyListings(
    @CurrentUser('sub') userId: string,
    @Query() query: QueryMyListingsDto,
  ) {
    return this.classifieds.findMyListings(userId, query);
  }

  @ApiBearerAuth()
  @Get('my/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.view')
  findMyListing(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.findMyListingById(id, userId);
  }

  @ApiBearerAuth()
  @Post('my')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.create')
  createListing(
    @Body() dto: CreateListingDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.createListing(dto, userId);
  }

  @ApiBearerAuth()
  @Patch('my/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.view')
  async updateListing(
    @Param('id') id: string,
    @Body() dto: UpdateListingDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.classifieds.updateListing(id, dto, userId, permissions);
  }

  @ApiBearerAuth()
  @Delete('my/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.view')
  async deleteListing(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    const { filenames } = await this.classifieds.deleteListing(
      id,
      userId,
      permissions,
    );

    // Удаляем файлы с диска
    const { unlinkSync } = await import('fs');
    const { join } = await import('path');
    const uploadDir = join(process.cwd(), 'uploads', 'listings');

    for (const filename of filenames) {
      try {
        unlinkSync(join(uploadDir, filename));
      } catch {
        // файл уже удалён или не существует — игнорируем
      }
    }
  }

  @ApiBearerAuth()
  @Post('my/:id/submit')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.update.own')
  submitForModeration(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.submitForModeration(id, userId);
  }

  @ApiBearerAuth()
  @Post('my/:id/sold')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.update.own')
  markAsSold(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.markAsSold(id, userId);
  }

  @ApiBearerAuth()
  @Post('my/:id/archive')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.update.own')
  archiveListing(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.archiveListing(id, userId);
  }

  // ============================================================
  // Изображения
  // ============================================================

  @ApiBearerAuth()
  @Post('my/:id/images')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.update.own')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', imageMulterOptions))
  addImage(
    @Param('id') listingId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentUser('sub') userId: string,
  ) {
    return this.classifieds.addImage(listingId, userId, {
      filename: file.filename,
      originalname: file.originalname,
      mimetype: file.mimetype,
      size: file.size,
    });
  }

  @ApiBearerAuth()
  @Delete('images/:imageId')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.view')
  async removeImage(
    @Param('imageId') imageId: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    const { filename } = await this.classifieds.removeImage(
      imageId,
      userId,
      permissions,
    );

    // Удаляем файл с диска
    const { unlinkSync } = await import('fs');
    const { join } = await import('path');
    try {
      unlinkSync(join(process.cwd(), 'uploads', 'listings', filename));
    } catch {
      // игнорируем
    }
  }

  @ApiBearerAuth()
  @Patch('my/:id/images/reorder')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.update.own')
  async reorderImages(
    @Param('id') listingId: string,
    @Body() dto: ReorderImagesDto,
    @CurrentUser('sub') userId: string,
  ) {
    await this.classifieds.reorderImages(listingId, userId, dto.imageIds);
    return { ok: true };
  }

  // ============================================================
  // Админские — список и модерация
  // ============================================================

  @ApiBearerAuth()
  @Get('admin/all')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  findAllAdmin(@Query() query: QueryListingsDto) {
    return this.classifieds.findAllAdmin(query);
  }

  @ApiBearerAuth()
  @Get('admin/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  findAnyById(@Param('id') id: string) {
    return this.classifieds.findAnyById(id);
  }

  @ApiBearerAuth()
  @Post('admin/:id/moderate')
  @UseGuards(PermissionsGuard)
  @Permissions('classifieds.moderate')
  moderateListing(
    @Param('id') id: string,
    @Body() dto: ModerateListingDto,
    @CurrentUser('sub') moderatorId: string,
  ) {
    return this.classifieds.moderateListing(id, dto, moderatorId);
  }
}
