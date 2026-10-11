import {
  WebSocketGateway,
  WebSocketServer,
  OnGatewayConnection,
  OnGatewayDisconnect,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { WsJwtGuard } from '../chat/ws-jwt.guard';

interface AuthenticatedSocket extends Socket {
  data: {
    user: {
      sub: string;
      email: string;
    };
  };
}

/**
 * WebSocket-шлюз для уведомлений.
 *
 * Namespace: /notifications
 *
 * Каждый подключённый пользователь автоматически попадает в комнату
 * `user:<userId>` — туда мы отправляем персональные уведомления.
 */
@WebSocketGateway({
  namespace: '/notifications',
  cors: {
    origin: process.env.CORS_ORIGIN?.split(',').map((s) => s.trim()) ?? [
      'http://localhost:5173',
    ],
    credentials: true,
  },
})
export class NotificationsGateway
  implements OnGatewayConnection, OnGatewayDisconnect
{
  @WebSocketServer()
  server: Server;

  private readonly logger = new Logger(NotificationsGateway.name);

  constructor(private readonly wsJwt: WsJwtGuard) {}

  async handleConnection(client: AuthenticatedSocket) {
    const ok = await this.wsJwt.authenticate(client);
    if (!ok) {
      this.logger.warn(`Отклонено подключение: ${client.id}`);
      client.emit('auth:error', { message: 'Аутентификация не пройдена' });
      client.disconnect(true);
      return;
    }

    const userId = client.data.user.sub;
    await client.join(`user:${userId}`);

    this.logger.log(
      `Подключён пользователь ${userId} (socket ${client.id})`,
    );

    client.emit('connected', { userId });
  }

  handleDisconnect(client: AuthenticatedSocket) {
    const userId = client.data?.user?.sub;
    this.logger.log(
      `Отключён пользователь ${userId ?? 'unknown'} (socket ${client.id})`,
    );
  }

  /**
   * Отправить событие конкретному пользователю.
   * Если пользователь не подключён — ничего не произойдёт.
   */
  sendToUser(userId: string, event: string, payload: unknown): void {
    if (!this.server) {
      this.logger.warn(
        `server не инициализирован, пропускаю отправку ${event} для ${userId}`,
      );
      return;
    }
    this.server.to(`user:${userId}`).emit(event, payload);
  }

  /**
   * Отправить событие списку пользователей.
   */
  sendToUsers(userIds: string[], event: string, payload: unknown): void {
    if (!this.server) return;
    for (const userId of userIds) {
      this.server.to(`user:${userId}`).emit(event, payload);
    }
  }

  /**
   * Количество активных соединений (для отладки).
   */
  async getConnectionCount(): Promise<number> {
    if (!this.server) return 0;
    const sockets = await this.server.fetchSockets();
    return sockets.length;
  }
}
