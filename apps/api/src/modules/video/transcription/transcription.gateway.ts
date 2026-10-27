import {
  ConnectedSocket,
  MessageBody,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
} from '@nestjs/websockets';
import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { Socket } from 'socket.io';
import WebSocket from 'ws';
import { TranscriptionService } from './transcription.service';
import { TranscriptionStartPayload } from './transcription.types';

@WebSocketGateway({ namespace: '/transcription' })
export class TranscriptionGateway implements OnGatewayDisconnect {
  private readonly logger = new Logger(TranscriptionGateway.name);

  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly transcription: TranscriptionService,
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

  async handleDisconnect(client: Socket) {
    const dg = client.data.dg as WebSocket | undefined;
    if (dg) {
      try {
        if (dg.readyState === WebSocket.OPEN) {
          dg.send(JSON.stringify({ type: 'CloseStream' }));
        }
        dg.close();
      } catch {
        /* ignore */
      }
    }
    if (client.data.transcriptId) {
      await this.transcription
        .endTranscript(client.data.transcriptId)
        .catch(() => undefined);
    }
    this.logger.log(`disconnected ${client.id}`);
  }

  @SubscribeMessage('transcription:start')
    async onStart(
      @ConnectedSocket() client: Socket,
      @MessageBody() body: TranscriptionStartPayload,
    ) {
      this.logger.log(`[DG] start room=${body.roomId} user=${client.data.userId}`);

      if (!this.transcription.isConfigured()) {
        client.emit('transcription:status', {
          roomId: body.roomId,
          status: 'error',
          message: 'Deepgram не настроен (DEEPGRAM_API_KEY)',
        });
        return;
      }

      const transcriptId = await this.transcription.ensureTranscript(body.roomId);
      const keyterms = await this.transcription.getKeytermsForRoom(body.roomId);
      //const url = this.transcription.buildDeepgramUrl(keyterms);
      const url = this.transcription.buildDeepgramUrl(keyterms, body.sampleRate ?? 16000);
      this.logger.log(`[DG] connecting to Deepgram: ${url.split('?')[0]}`);

      const dg = this.transcription.createDeepgramSocket(
        url,
        (res) => {
          this.logger.log(`[DG] message type=${res.type} is_final=${res.is_final}`);
          if (res.type !== 'Results') return;
          const alt = res.channel?.alternatives?.[0];
          const text = alt?.transcript ?? '';
          if (!text.trim()) return;
          // ... segment, client.emit('transcript'), saveSegment
        },
        (err) => {
          this.logger.error(`[DG] Deepgram error: ${err.message}`);
          client.emit('transcription:status', {
            roomId: body.roomId,
            status: 'error',
            message: err.message,
          });
        },
        () => {
          this.logger.log(`[DG] socket closed`);
          client.emit('transcription:status', { roomId: body.roomId, status: 'stopped' });
        },
      );

      // ← ОЧЕРЕДЬ чанков до open
      const pendingChunks: Buffer[] = [];
      dg.on('open', () => {
        this.logger.log(`[DG] dg open, flushing ${pendingChunks.length} chunks`);
        for (const c of pendingChunks) {
          dg.send(c);
        }
        pendingChunks.length = 0;
      });

      client.data.dg = dg;
      client.data.transcriptId = transcriptId;
      client.data.pendingChunks = pendingChunks;

      client.emit('transcription:status', {
        roomId: body.roomId,
        status: 'started',
      });
    }

  @SubscribeMessage('transcription:audio')
  handleAudio(
    @ConnectedSocket() client: Socket,
    @MessageBody() chunk: Buffer,
  ) {
    const dg = client.data.dg as WebSocket | undefined;
    if (!dg) {
      this.logger.warn(`[DG] audio without dg socket, user=${client.data.userId}`);
      return;
    }
    this.logger.log(`[DG] audio chunk size=${chunk?.length}`);
    if (dg.readyState === WebSocket.OPEN) {
      dg.send(chunk);
    } else {
      this.logger.warn(`[DG] dg not open, readyState=${dg.readyState}`);
    }
  }

  @SubscribeMessage('transcription:stop')
  async onStop(@ConnectedSocket() client: Socket) {
    this.logger.log(`[DG] stop requested by user=${client.data.userId}`);
    const dg = client.data.dg as WebSocket | undefined;
    if (dg) {
      try {
        if (dg.readyState === WebSocket.OPEN) {
          dg.send(JSON.stringify({ type: 'CloseStream' }));
        }
        dg.close();
      } catch (e) {
        this.logger.warn(`close dg: ${(e as Error).message}`);
      }
    }
    if (client.data.transcriptId) {
      await this.transcription
        .endTranscript(client.data.transcriptId)
        .catch(() => undefined);
    }
    client.data.dg = undefined;
    client.data.transcriptId = undefined;
  }
}
