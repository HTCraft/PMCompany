import {
  ConnectedSocket,
  MessageBody,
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
export class TranscriptionGateway {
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

  @SubscribeMessage('transcription:start')
  async onStart(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: TranscriptionStartPayload,
  ) {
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
    const url = this.transcription.buildDeepgramUrl(keyterms);

    let closed = false;

    const dg = this.transcription.createDeepgramSocket(
      url,
      (res) => {
        if (res.type !== 'Results') return;
        const alt = res.channel?.alternatives?.[0];
        const text = alt?.transcript ?? '';
        if (!text.trim()) return;
        const words = alt?.words ?? [];
        const startMs = (words[0]?.start ?? res.start ?? 0) * 1000;
        const endMs = startMs + (res.duration ?? 0) * 1000;
        const speaker = words[0]?.speaker ?? null;

        const segment = {
          content: text,
          startMs,
          endMs,
          confidence: alt?.confidence ?? 0,
          speakerLabel: speaker,
          isFinal: res.is_final ?? false,
        };

        client.emit('transcript', { roomId: body.roomId, segment });

        if (segment.isFinal) {
          this.transcription
            .saveSegment(transcriptId, segment)
            .catch((e) =>
              this.logger.warn(`save segment failed: ${(e as Error).message}`),
            );
        }
      },
      (err) => {
        this.logger.error(`Deepgram error: ${err.message}`);
        client.emit('transcription:status', {
          roomId: body.roomId,
          status: 'error',
          message: err.message,
        });
      },
      () => {
        if (!closed) {
          client.emit('transcription:status', {
            roomId: body.roomId,
            status: 'stopped',
          });
        }
      },
    );

    client.data.dg = dg;
    client.data.transcriptId = transcriptId;

    client.emit('transcription:status', {
      roomId: body.roomId,
      status: 'started',
    });

    client.on('transcription:audio', (chunk: Buffer) => {
      if (dg.readyState === WebSocket.OPEN) {
        dg.send(chunk);
      }
    });

    client.on('transcription:stop', async () => {
      closed = true;
      try {
        if (dg.readyState === WebSocket.OPEN) dg.send(JSON.stringify({ type: 'CloseStream' }));
        dg.close();
      } catch (e) {
        this.logger.warn(`close dg: ${(e as Error).message}`);
      }
      if (client.data.transcriptId) {
        await this.transcription
          .endTranscript(client.data.transcriptId)
          .catch(() => undefined);
      }
    });

    client.on('disconnect', async () => {
      closed = true;
      try {
        if (dg.readyState === WebSocket.OPEN) dg.send(JSON.stringify({ type: 'CloseStream' }));
        dg.close();
      } catch {
        /* ignore */
      }
      if (client.data.transcriptId) {
        await this.transcription
          .endTranscript(client.data.transcriptId)
          .catch(() => undefined);
      }
    });
  }
}