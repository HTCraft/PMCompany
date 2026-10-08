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
  UseGuards,
} from '@nestjs/common';
import { ApiTags, ApiBearerAuth } from '@nestjs/swagger';
import { ForumService } from './forum.service';
import { RbacService } from '../rbac/rbac.service';
import { CreateForumCategoryDto } from './dto/create-category.dto';
import { UpdateForumCategoryDto } from './dto/update-category.dto';
import { CreateTopicDto } from './dto/create-topic.dto';
import { UpdateTopicDto } from './dto/update-topic.dto';
import { CreatePostDto } from './dto/create-post.dto';
import { UpdatePostDto } from './dto/update-post.dto';
import { QueryTopicsDto } from './dto/query-topics.dto';
import { QueryPostsDto } from './dto/query-posts.dto';
import { Public } from '../../common/decorators/public.decorator';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Forum')
@Controller('forum')
export class ForumController {
  constructor(
    private readonly forum: ForumService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Категории — публичные
  // ============================================================

  @Public()
  @Get('categories')
  findActiveCategories() {
    return this.forum.findActiveCategories();
  }

  @Public()
  @Get('categories/:slug')
  findCategory(@Param('slug') slug: string) {
    return this.forum.findCategoryBySlug(slug);
  }

  // ============================================================
  // Категории — админские
  // ============================================================

  @ApiBearerAuth()
  @Get('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.moderate')
  findAllCategories() {
    return this.forum.findAllCategories();
  }

  @ApiBearerAuth()
  @Post('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.moderate')
  createCategory(@Body() dto: CreateForumCategoryDto) {
    return this.forum.createCategory(dto);
  }

  @ApiBearerAuth()
  @Patch('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.moderate')
  updateCategory(@Param('id') id: string, @Body() dto: UpdateForumCategoryDto) {
    return this.forum.updateCategory(id, dto);
  }

  @ApiBearerAuth()
  @Delete('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.moderate')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(@Param('id') id: string) {
    await this.forum.deleteCategory(id);
  }

  // ============================================================
  // Темы — публичные
  // ============================================================

  @Public()
  @Get('categories/:slug/topics')
  findTopics(
    @Param('slug') slug: string,
    @Query() query: QueryTopicsDto,
  ) {
    return this.forum.findTopicsByCategory(slug, query);
  }

  @Public()
  @Get('topics/:slug')
  async findTopic(@Param('slug') slug: string) {
    const topic = await this.forum.findTopicBySlug(slug);
    // Асинхронно увеличиваем счётчик просмотров, не блокируя ответ
    void this.forum.incrementTopicViews(topic.id);
    return topic;
  }

  // ============================================================
  // Темы — защищённые
  // ============================================================

  @ApiBearerAuth()
  @Post('categories/:slug/topics')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.topic.create')
  createTopic(
    @Param('slug') slug: string,
    @Body() dto: CreateTopicDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.forum.createTopic(slug, dto, userId);
  }

  @ApiBearerAuth()
  @Patch('topics/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.view')
  async updateTopic(
    @Param('id') id: string,
    @Body() dto: UpdateTopicDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.forum.updateTopic(id, dto, userId, permissions);
  }

  @ApiBearerAuth()
  @Delete('topics/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.view')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteTopic(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    await this.forum.deleteTopic(id, userId, permissions);
  }

  // ============================================================
  // Посты — публичные
  // ============================================================

  @Public()
  @Get('topics/:slug/posts')
  findPosts(
    @Param('slug') slug: string,
    @Query() query: QueryPostsDto,
  ) {
    return this.forum.findPostsByTopic(slug, query);
  }

  // ============================================================
  // Посты — защищённые
  // ============================================================

  @ApiBearerAuth()
  @Post('topics/:slug/posts')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.post.create')
  createPost(
    @Param('slug') slug: string,
    @Body() dto: CreatePostDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.forum.createPost(slug, dto, userId);
  }

  @ApiBearerAuth()
  @Patch('posts/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.view')
  async updatePost(
    @Param('id') id: string,
    @Body() dto: UpdatePostDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.forum.updatePost(id, dto, userId, permissions);
  }

  @ApiBearerAuth()
  @Delete('posts/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('forum.view')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePost(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    await this.forum.deletePost(id, userId, permissions);
  }
}
