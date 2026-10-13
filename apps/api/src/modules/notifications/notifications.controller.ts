import {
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
import { NotificationsService } from './notifications.service';
import { QueryNotificationsDto } from './dto/query-notifications.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Notifications')
@ApiBearerAuth()
@Controller('notifications')
@UseGuards(PermissionsGuard)
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  // ============================================================
  // Список
  // ============================================================

  @Get()
  findMine(
    @CurrentUser('sub') userId: string,
    @Query() query: QueryNotificationsDto,
  ) {
    return this.notifications.findUserNotifications(userId, query);
  }

  @Get('unread-count')
  async getUnreadCount(@CurrentUser('sub') userId: string) {
    const count = await this.notifications.getUnreadCount(userId);
    return { count };
  }

  @Get('me/counters')
  getMyCounters(@CurrentUser('sub') userId: string) {
    return this.notifications.getMyCounters(userId);
  }

  // ============================================================
  // Отметки прочтения
  // ============================================================

  @Patch(':id/read')
  markAsRead(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    return this.notifications.markAsRead(userId, id);
  }

  @Post('read-all')
  markAllAsRead(@CurrentUser('sub') userId: string) {
    return this.notifications.markAllAsRead(userId);
  }

  // ============================================================
  // Удаление
  // ============================================================

  @Delete('read')
  @HttpCode(HttpStatus.OK)
  deleteAllRead(@CurrentUser('sub') userId: string) {
    return this.notifications.deleteAllRead(userId);
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.notifications.delete(userId, id);
  }
}
