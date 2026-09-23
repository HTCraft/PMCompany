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
import { WsJwtGuard } from './ws-jwt.guard';
import { CreateMessageDto } from './dto/create-message.dto';

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      sub: string;
      email: string;
    };
    rooms?: string[];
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

    // Уведомляем клиента о готовности
    client.emit('connected', {
      userId,
      rooms: roomIds,
    });
  }

  handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data?.user?.sub;
    this.logger.log(
      `Отключён пользователь ${userId ?? 'unknown'} (socket ${client.id})`,
    );
  }

  // ============================================================
  // Отправка сообщения
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('message:send')
  async onMessageSend(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    payload: {
      roomId: string;
      content: string;
    },
  ) {
    const userId = client.data.user.sub;

    try {
      if (!payload?.roomId || !payload?.content) {
        client.emit('message:error', {
          message: 'Не указан roomId или content',
        });
        return;
      }

      // Проверяем право на отправку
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

      // Создаём сообщение через сервис
      const dto: CreateMessageDto = { content: payload.content };
      const message = await this.chat.createMessage(
        payload.roomId,
        dto,
        userId,
      );

      // Рассылаем всем в комнате
      this.server.to(`room:${payload.roomId}`).emit('message:new', {
        roomId: payload.roomId,
        message,
      });

      return { ok: true, messageId: message.id };
    } catch (e) {
      this.logger.error(
        `Ошибка отправки сообщения: ${e instanceof Error ? e.message : e}`,
      );
      client.emit('message:error', {
        message:
          e instanceof Error ? e.message : 'Не удалось отправить сообщение',
      });
    }
  }

  // ============================================================
  // Редактирование сообщения
  // ============================================================

  @UseGuards(WsJwtGuard)
  @SubscribeMessage('message:edit')
  async onMessageEdit(
    @ConnectedSocket() client: AuthenticatedSocket,
    @MessageBody()
    payload: {
      messageId: string;
      content: string;
    },
  ) {
    const userId = client.data.user.sub;

    try {
      const message = await this.chat.updateMessage(
        payload.messageId,
        { content: payload.content },
        userId,
      );

      // Рассылаем всем в комнате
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
  // Удаление сообщения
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
      // Проверяем доступ к комнате
      await this.chat.findRoomById(payload.roomId, userId);

      // Отправляем всем в комнате, кроме самого отправителя
      client.to(`room:${payload.roomId}`).emit('room:typing', {
        roomId: payload.roomId,
        userId,
        email: client.data.user.email,
        isTyping: !!payload.isTyping,
      });
    } catch {
      // игнорируем — пользователь без доступа просто не сможет отправлять
    }
  }

  // ============================================================
  // Пометить комнату прочитанной (через WebSocket)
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
  // Публичный метод для внешних сервисов
  // ============================================================

  /**
   * Отправить уведомление в комнату из другого модуля.
   * Например, при создании объявления — уведомить модераторов в чате.
   */
  emitToRoom(roomId: string, event: string, payload: unknown) {
    this.server.to(`room:${roomId}`).emit(event, payload);
  }
}