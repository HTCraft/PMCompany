import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { JwtPayload } from '../../common/decorators/current-user.decorator';
import { RbacService } from '../rbac/rbac.service';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { MoveTaskDto } from './dto/move-task.dto';

interface AuthRequest extends Request { user: JwtPayload }

@ApiTags('Tasks')
@ApiBearerAuth('bearer')
@UseGuards(JwtAuthGuard, PermissionsGuard)
@Controller('tasks')
export class TasksController {
  constructor(
    private readonly tasks: TasksService,
    private readonly rbac: RbacService,
  ) {}

  @Get('boards')
  @Permissions('tasks.view')
  async getBoards() {
    return this.tasks.getBoards();
  }

  @Get('boards/:id')
  @Permissions('tasks.view')
  async getBoard(@Param('id') id: string) {
    return this.tasks.getBoard(id);
  }

  @Get('stats')
  @Permissions('tasks.view')
  async getStats() {
    return this.tasks.getStats();
  }

  @Post()
  @Permissions('tasks.create')
  async createTask(@Req() req: AuthRequest, @Body() dto: CreateTaskDto) {
    return this.tasks.createTask(req.user.sub, dto);
  }

  @Patch(':id')
  @Permissions('tasks.view')
  async updateTask(@Req() req: AuthRequest, @Param('id') id: string, @Body() dto: UpdateTaskDto) {
    const canAny = await this.rbac.hasAnyPermission(req.user.sub, ['tasks.update.any']);
    return this.tasks.updateTask(id, req.user.sub, canAny, dto);
  }

  @Patch(':id/move')
  @Permissions('tasks.view')
  async moveTask(
    @Req() req: AuthRequest,
    @Param('id') id: string,
    @Body() dto: MoveTaskDto,
  ) {
    const canUpdateAny = await this.rbac.hasAnyPermission(req.user.sub, [
      'tasks.update.any',
    ]);
    return this.tasks.moveTask(id, req.user.sub, canUpdateAny, dto);
  }
}
