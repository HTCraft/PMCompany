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
import { TicketsService } from './tickets.service';
import { RbacService } from '../rbac/rbac.service';
import { CreateTicketDto,  } from './dto/create-ticket.dto';
import { AssignTicketDto } from './dto/assign-ticket.dto';
import { ChangeStatusDto } from './dto/change-status.dto';
import { ChangePriorityDto } from './dto/change-priority.dto';
import { CreateCommentDto } from './dto/create-comment.dto';
import { QueryTicketsDto } from './dto/query-tickets.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import {
  CreateTicketCategoryDto,
  UpdateTicketCategoryDto,
  CreateTicketPriorityDto,
  UpdateTicketPriorityDto,
  CreateTicketStatusDto,
  UpdateTicketStatusDto,
} from './dto/admin-ticket.dto';

@ApiTags('Tickets')
@ApiBearerAuth()
@Controller('tickets')
export class TicketsController {
  constructor(
    private readonly tickets: TicketsService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Список и карточка
  // ============================================================

  @Get()
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.view.own')
  async findAll(
    @CurrentUser('sub') userId: string,
    @Query() query: QueryTicketsDto,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.findAll(userId, permissions, query);
  }

  // 2. Справочники ← ДО :id
  @Get('dictionaries')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.view.own')
  getDictionaries() {
    return this.tickets.getDictionaries();
  }

  // ============================================================
  // Админские эндпоинты: справочники
  // ============================================================

  // --- Категории ---
  @Get('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.categories.manage')
  findAllCategories(@Query('includeInactive') includeInactive?: string) {
    return this.tickets.findAllCategories(includeInactive === 'true');
  }

  @Post('admin/categories')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.categories.manage')
  createCategory(@Body() dto: CreateTicketCategoryDto) {
    return this.tickets.createCategory(dto);
  }

  @Patch('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.categories.manage')
  updateCategory(
    @Param('id') id: string,
    @Body() dto: UpdateTicketCategoryDto,
  ) {
    return this.tickets.updateCategory(id, dto);
  }

  @Delete('admin/categories/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.categories.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteCategory(@Param('id') id: string) {
    await this.tickets.deleteCategory(id);
  }

  // --- Приоритеты ---
  @Get('admin/priorities')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.priorities.manage')
  findAllPriorities(@Query('includeInactive') includeInactive?: string) {
    return this.tickets.findAllPriorities(includeInactive === 'true');
  }

  @Post('admin/priorities')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.priorities.manage')
  createPriority(@Body() dto: CreateTicketPriorityDto) {
    return this.tickets.createPriority(dto);
  }

  @Patch('admin/priorities/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.priorities.manage')
  updatePriority(
    @Param('id') id: string,
    @Body() dto: UpdateTicketPriorityDto,
  ) {
    return this.tickets.updatePriority(id, dto);
  }

  @Delete('admin/priorities/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.priorities.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deletePriority(@Param('id') id: string) {
    await this.tickets.deletePriority(id);
  }

  // --- Статусы ---
  @Get('admin/statuses')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.statuses.manage')
  findAllStatuses(@Query('includeInactive') includeInactive?: string) {
    return this.tickets.findAllStatuses(includeInactive === 'true');
  }

  @Post('admin/statuses')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.statuses.manage')
  createStatus(@Body() dto: CreateTicketStatusDto) {
    return this.tickets.createStatus(dto);
  }

  @Patch('admin/statuses/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.statuses.manage')
  updateStatus(
    @Param('id') id: string,
    @Body() dto: UpdateTicketStatusDto,
  ) {
    return this.tickets.updateStatus(id, dto);
  }

  @Delete('admin/statuses/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.statuses.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteStatus(@Param('id') id: string) {
    await this.tickets.deleteStatus(id);
  }

  @Get(':id')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.view.own')
  async findById(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.findById(id, userId, permissions);
  }

  // ============================================================
  // Создание
  // ============================================================

  @Post()
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.create')
  create(
    @Body() dto: CreateTicketDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.tickets.create(dto, userId);
  }

  // ============================================================
  // Управление заявкой (SUPPORT)
  // ============================================================

  @Patch(':id/assign')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.assign')
  async assign(
    @Param('id') id: string,
    @Body() dto: AssignTicketDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.assign(id, dto, userId, permissions);
  }

  @Patch(':id/status')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.update.status')
  async changeStatus(
    @Param('id') id: string,
    @Body() dto: ChangeStatusDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.changeStatus(id, dto, userId, permissions);
  }

  @Patch(':id/priority')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.assign')
  async changePriority(
    @Param('id') id: string,
    @Body() dto: ChangePriorityDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.changePriority(id, dto, userId, permissions);
  }

  // ============================================================
  // Комментарии
  // ============================================================

  @Get(':id/comments')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.view.own')
  async findComments(
    @Param('id') ticketId: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.findComments(ticketId, userId, permissions);
  }

  @Post(':id/comments')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.comment.own')
  async createComment(
    @Param('id') ticketId: string,
    @Body() dto: CreateCommentDto,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    return this.tickets.createComment(ticketId, dto, userId, permissions);
  }

  @Delete('comments/:commentId')
  @UseGuards(PermissionsGuard)
  @Permissions('tickets.comment.own')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteComment(
    @Param('commentId') commentId: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    await this.tickets.deleteComment(commentId, userId, permissions);
  }
}
