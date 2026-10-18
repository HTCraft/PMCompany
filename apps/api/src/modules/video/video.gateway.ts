import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { Logger, UseGuards } from '@nestjs/common';
import { Server, Socket } from 'socket.io';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import {
  VideoAnswerPayload,
  VideoIcePayload,
  VideoJoinPayload,
  VideoOfferPayload,
  VideoParticipantEvent,
} from './video.types';

@WebSocketGateway({
  namespace: '/video',
  cors: { origin: true, credentials: true },
})
export class VideoGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(VideoGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
  ) {}

  handleConnection(client: Socket) {
    try {
      const token =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers.authorization?.replace(/^Bearer\s+/i, '') ??
          undefined);
      if (!token) throw new Error('no token');
      const payload = this.jwt.verify(token, {
        secret: this.config.get<string>('jwt.accessSecret')!,
      });
      if (payload.type !== 'access') throw new Error('wrong token type');
      client.data.userId = payload.sub;
      client.data.email = payload.email;
      this.logger.log(`connected ${client.id} user=${payload.sub}`);
    } catch (e) {
      this.logger.warn(`reject ${client.id}: ${(e as Error).message}`);
      client.disconnect(true);
    }
  }

  handleDisconnect(client: Socket) {
    const userId = client.data.userId as string | undefined;
    if (!userId) return;
    for (const room of client.rooms) {
      if (room !== client.id) {
        client.to(room).emit('participant-left', {
          roomId: room,
          userId,
        } satisfies VideoParticipantEvent);
      }
    }
  }

  @SubscribeMessage('join-room')
  async onJoin(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VideoJoinPayload,
  ) {
    const userId = client.data.userId as string;
    if (!userId) return;
    await client.join(body.roomId);
    client.to(body.roomId).emit('participant-joined', {
      roomId: body.roomId,
      userId,
      email: client.data.email,
    } satisfies VideoParticipantEvent);
    return { ok: true };
  }

  @SubscribeMessage('leave-room')
  async onLeave(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: VideoJoinPayload,
  ) {
    const userId = client.data.userId as string;
    await client.leave(body.roomId);
    client.to(body.roomId).emit('participant-left', {
      roomId: body.roomId,
      userId,
    } satisfies VideoParticipantEvent);
    return { ok: true };
  }

  @SubscribeMessage('offer')
  onOffer(@ConnectedSocket() client: Socket, @MessageBody() body: VideoOfferPayload) {
    const from = client.data.userId as string;
    this.server
      .to(body.roomId)
      .except(client.id)
      .emit('offer', { ...body, fromUserId: from });
  }

  @SubscribeMessage('answer')
  onAnswer(@ConnectedSocket() client: Socket, @MessageBody() body: VideoAnswerPayload) {
    const from = client.data.userId as string;
    this.server
      .to(body.roomId)
      .except(client.id)
      .emit('answer', { ...body, fromUserId: from });
  }

  @SubscribeMessage('ice-candidate')
  onIce(@ConnectedSocket() client: Socket, @MessageBody() body: VideoIcePayload) {
    const from = client.data.userId as string;
    this.server
      .to(body.roomId)
      .except(client.id)
      .emit('ice-candidate', { ...body, fromUserId: from });
  }
}