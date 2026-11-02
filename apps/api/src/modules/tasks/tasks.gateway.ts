import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Server, Socket } from 'socket.io';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';

@WebSocketGateway({ namespace: '/tasks' })
export class TasksGateway {
  @WebSocketServer()
  server!: Server;
  private readonly logger = new Logger(TasksGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  handleConnection(client: Socket) {
    try {
      const token = (client.handshake.auth?.token as string) || 
        client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '');
      if (!token) throw new Error('no token');
      const payload = this.jwt.verify(token, { secret: this.config.get<string>('jwt.accessSecret')! });
      if (payload.type !== 'access') throw new Error('wrong type');
      client.data.userId = payload.sub;
    } catch (e) {
      client.disconnect(true);
    }
  }

  @SubscribeMessage('join-board')
  onJoin(@ConnectedSocket() client: Socket, @MessageBody() boardId: string) {
    client.join(`board:${boardId}`);
  }

  @SubscribeMessage('leave-board')
  onLeave(@ConnectedSocket() client: Socket, @MessageBody() boardId: string) {
    client.leave(`board:${boardId}`);
  }

  // Методы broadcast (вызываются из TasksService через EventEmitter или напрямую)
  broadcastTaskMoved(boardId: string, payload: any) {
    this.server.to(`board:${boardId}`).emit('task:moved', payload);
  }
  broadcastTaskCreated(boardId: string, payload: any) {
    this.server.to(`board:${boardId}`).emit('task:created', payload);
  }
}