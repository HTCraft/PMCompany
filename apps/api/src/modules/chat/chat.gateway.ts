import {
  WebSocketGateway,
  WebSocketServer,
  SubscribeMessage,
  OnGatewayConnection,
  OnGatewayDisconnect,
  ConnectedSocket,
  MessageBody,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { ChatService } from './chat.service';
import { RbacService } from '../rbac/rbac.service';
import { RedisService } from '../../redis/redis.service';
import { WsJwtGuard } from './ws-jwt.guard';
import { CreateMessageDto } from './dto/create-message.dto';

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      sub: string;
      email: string;
    };
    rooms?: string[];
    heartbeat?: NodeJS.Timeout;
  };
}

@WebSocketGateway({
  namespace: '/chat',
  cors: {
    origin: ['http://localhost:5173'],
    credentials: true,
  },
})
export class ChatGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(ChatGateway.name);

  constructor(
    private readonly chat: ChatService,
    private readonly rbac: RbacService,
    private readonly redis: RedisService,
    private readonly wsJwt: WsJwtGuard,
  ) {}

  // ============================================================
  // Подключение / отключение
  // ============================================================

  async handleConnection(client: AuthenticatedSocket) {
    const ok = await this.wsJwt.authenticate(client);
    if (!ok) {
      this.logger.warn(`Отклонено подключение: ${client.id}`);
      client.emit('auth:error', { message: 'Аутентификация не пройдена' });
      client.disconnect(true);
      return;
    }

    const userId = client.data.user.sub;
    this.logger.log(`Подключён пользователь ${userId} (socket ${client.id})`);

    // Подписываем на все доступные комнаты
    const roomIds = await this.chat.getUserAccessibleRoomIds(userId);
    for (const roomId of roomIds) {
      await client.join(`room:${roomId}`);
    }
    client.data.rooms = roomIds;

    // Помечаем онлайн
    await this.redis.setOnline(userId, client.id);

    // Уведомляем клиента о готовности
    client.emit('connected', {
      userId,
      rooms: roomIds,
    });

    // Уведомляем остальных о появлении пользователя онлайн
    this.broadcastUserStatus(userId, true);

    // Heartbeat: продлеваем TTL каждые 30 секунд
    client.data.heartbeat = setInterval(() => {
      this.redis.refreshOnline(userId, client.id).catch(() => {
        // игнорируем
      });
    }, 30_000);
  }

  async handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data?.user?.sub;

    // Останавливаем heartbeat
    if (client.data?.heartbeat) {
      clearInterval(client.data.heartbeat);
    }

    if (userId) {
      await this.redis.setOffline(userId, client.id);

      // Проверяем, остался ли пользователь онлайн (в других вкладках)
      const stillOnline = await this.redis.isOnline(userId);
      if (!stillOnline) {
        this.broadcastUserStatus(userId, false);
      }
    }

    this.logger.log(
      `Отключён пользователь ${userId ?? 'unknown'} (socket ${client.id})`,
    );
  }

  /**
   * Рассылает событие user:online / user:offline во все комнаты,
   * где состоит пользователь.
   */
  private async broadcastUserStatus(userId: string, online: boolean) {
    const roomIds = await this.chat.getUserAccessibleRoomIds(userId);
    const event = online ? 'user:online' : 'user:offline';

    for (const roomId of roomIds) {
      this.server.to(`room:${roomId}`).emit(event, { userId, roomId });
    }
  }

  // ============================================================
  // Отправка сообщения
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('message:send')
  async onMessageSend(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string; content: string },
  ) {
    const userId = client.data.user.sub;

    try {
      if (!payload?.roomId || !payload?.content) {
        client.emit('message:error', { message: 'Не указан roomId или content' });
        return;
      }

      const canSend = await this.rbac.hasPermission(
        userId,
        'chat.message.create',
      );
      if (!canSend) {
        client.emit('message:error', {
          message: 'Недостаточно прав для отправки сообщений',
        });
        return;
      }

      const dto: CreateMessageDto = { content: payload.content };
      const message = await this.chat.createMessage(
        payload.roomId,
        dto,
        userId,
      );

      this.server.to(`room:${payload.roomId}`).emit('message:new', {
        roomId: payload.roomId,
        message,
      });

      return { ok: true, messageId: message.id };
    } catch (e) {
      this.logger.error(
        `Ошибка отправки: ${e instanceof Error ? e.message : e}`,
      );
      client.emit('message:error', {
        message:
          e instanceof Error ? e.message : 'Не удалось отправить сообщение',
      });
    }
  }

  // ============================================================
  // Редактирование
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('message:edit')
  async onMessageEdit(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { messageId: string; content: string },
  ) {
    const userId = client.data.user.sub;

    try {
      const message = await this.chat.updateMessage(
        payload.messageId,
        { content: payload.content },
        userId,
      );

      this.server.to(`room:${message.roomId}`).emit('message:updated', {
        roomId: message.roomId,
        message,
      });

      return { ok: true };
    } catch (e) {
      client.emit('message:error', {
        message:
          e instanceof Error ? e.message : 'Не удалось отредактировать',
      });
    }
  }

  // ============================================================
  // Удаление
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('message:delete')
  async onMessageDelete(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { messageId: string },
  ) {
    const userId = client.data.user.sub;

    try {
      const permissions = await this.rbac.getUserPermissions(userId);
      const message = await this.chat.deleteMessage(
        payload.messageId,
        userId,
        permissions,
      );

      this.server.to(`room:${message.roomId}`).emit('message:deleted', {
        roomId: message.roomId,
        messageId: message.id,
      });

      return { ok: true };
    } catch (e) {
      client.emit('message:error', {
        message: e instanceof Error ? e.message : 'Не удалось удалить',
      });
    }
  }

  // ============================================================
  // Индикатор «печатает»
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('room:typing')
  async onTyping(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string; isTyping: boolean },
  ) {
    const userId = client.data.user.sub;
    if (!payload?.roomId) return;

    try {
      await this.chat.findRoomById(payload.roomId, userId);
      client.to(`room:${payload.roomId}`).emit('room:typing', {
        roomId: payload.roomId,
        userId,
        email: client.data.user.email,
        isTyping: !!payload.isTyping,
      });
    } catch {
      // игнорируем
    }
  }

  // ============================================================
  // Пометить комнату прочитанной
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('room:read')
  async onRoomRead(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    const userId = client.data.user.sub;
    if (!payload?.roomId) return;

    try {
      await this.chat.markAsRead(payload.roomId, userId);
      return { ok: true };
    } catch {
      return { ok: false };
    }
  }

  // ============================================================
  // Список онлайн-пользователей в комнате
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('room:online-members')
  async onOnlineMembers(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody() payload: { roomId: string },
  ) {
    const userId = client.data.user.sub;
    if (!payload?.roomId) return;

    try {
      await this.chat.findRoomById(payload.roomId, userId);
      const members = await this.chat.findRoomMembers(payload.roomId);
      const memberIds = members.map((m) => m.userId);
      const online = await this.redis.filterOnline(memberIds);

      return { ok: true, onlineUserIds: online };
    } catch {
      return { ok: false, onlineUserIds: [] };
    }
  }

  // ============================================================
  // Публичный метод для внешних сервисов
  // ============================================================

  emitToRoom(roomId: string, event: string, payload: unknown) {
    this.server.to(`room:${roomId}`).emit(event, payload);
  }
}
