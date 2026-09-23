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
import { ChatService } from './chat.service';
import { RbacService } from '../rbac/rbac.service';
import { QueryMessagesDto } from './dto/query-messages.dto';
import { CreateMessageDto } from './dto/create-message.dto';
import { UpdateMessageDto } from './dto/update-message.dto';
import { CreateRoomDto } from './dto/create-room.dto';
import { UpdateRoomDto } from './dto/update-room.dto';
import { AddRoomMemberDto } from './dto/add-room-member.dto';
import { Permissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Chat')
@ApiBearerAuth()
@Controller('chat')
export class ChatController {
  constructor(
    private readonly chat: ChatService,
    private readonly rbac: RbacService,
  ) {}

  // ============================================================
  // Свои комнаты
  // ============================================================

  @Get('rooms')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  findUserRooms(@CurrentUser('sub') userId: string) {
    return this.chat.findUserRooms(userId);
  }

  @Get('rooms/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  findRoom(@Param('id') id: string, @CurrentUser('sub') userId: string) {
    return this.chat.findRoomById(id, userId);
  }

  @Get('rooms/:id/members')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  async findRoomMembers(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    await this.chat.findRoomById(id, userId); // проверка доступа
    return this.chat.findRoomMembers(id);
  }

  // ============================================================
  // Сообщения
  // ============================================================

  @Get('rooms/:id/messages')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  findMessages(
    @Param('id') id: string,
    @Query() query: QueryMessagesDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chat.findMessages(id, query, userId);
  }

  @Post('rooms/:id/messages')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.message.create')
  createMessage(
    @Param('id') id: string,
    @Body() dto: CreateMessageDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chat.createMessage(id, dto, userId);
  }

  @Patch('messages/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  updateMessage(
    @Param('id') id: string,
    @Body() dto: UpdateMessageDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chat.updateMessage(id, dto, userId);
  }

  @Delete('messages/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteMessage(
    @Param('id') id: string,
    @CurrentUser('sub') userId: string,
  ) {
    const permissions = await this.rbac.getUserPermissions(userId);
    await this.chat.deleteMessage(id, userId, permissions);
  }

  @Post('rooms/:id/read')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.view')
  markAsRead(@Param('id') id: string, @CurrentUser('sub') userId: string) {
    return this.chat.markAsRead(id, userId);
  }

  // ============================================================
  // Админские — управление комнатами
  // ============================================================

  @Get('admin/rooms')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  findAllRooms() {
    return this.chat.findAllRooms();
  }

  @Post('admin/rooms')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  createRoom(
    @Body() dto: CreateRoomDto,
    @CurrentUser('sub') userId: string,
  ) {
    return this.chat.createRoom(dto, userId);
  }

  @Patch('admin/rooms/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  updateRoom(@Param('id') id: string, @Body() dto: UpdateRoomDto) {
    return this.chat.updateRoom(id, dto);
  }

  @Delete('admin/rooms/:id')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async deleteRoom(@Param('id') id: string) {
    await this.chat.deleteRoom(id);
  }

  // ============================================================
  // Админские — участники комнаты
  // ============================================================

  @Post('admin/rooms/:id/members')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  addRoomMember(
    @Param('id') roomId: string,
    @Body() dto: AddRoomMemberDto,
  ) {
    return this.chat.addRoomMember(roomId, dto);
  }

  @Delete('admin/rooms/:id/members/:userId')
  @UseGuards(PermissionsGuard)
  @Permissions('chat.room.manage')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeRoomMember(
    @Param('id') roomId: string,
    @Param('userId') userId: string,
  ) {
    await this.chat.removeRoomMember(roomId, userId);
  }
}