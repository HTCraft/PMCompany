import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import WebSocket from 'ws';

interface DeepgramResult {
  type: string;
  channel?: {
    alternatives?: Array<{
      transcript?: string;
      confidence?: number;
      words?: Array<{ start: number; end: number; speaker?: number }>;
    }>;
  };
  is_final?: boolean;
  start?: number;
  duration?: number;
}

@Injectable()
export class TranscriptionService {
  private readonly logger = new Logger(TranscriptionService.name);
  private readonly apiKey: string;
  private readonly model: string;
  private readonly language: string;
  private readonly diarize: boolean;

  constructor(
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    this.apiKey = this.config.get<string>('deepgram.apiKey') ?? '';
    this.model = this.config.get<string>('deepgram.model') ?? 'nova-3';
    this.language = this.config.get<string>('deepgram.language') ?? 'ru';
    this.diarize = this.config.get<boolean>('deepgram.diarize') === true;
  }

  isConfigured(): boolean {
    return Boolean(this.apiKey);
  }

  buildDeepgramUrl(keyterms: string[] = [], sampleRate = 16000): string {
    const params = new URLSearchParams({
      model: this.model,
      language: this.language,
      smart_format: 'true',
      interim_results: 'true',
      utterances: 'true',
      diarize: this.diarize ? 'true' : 'false',
      endpointing: '10',
      encoding: 'linear16',
      sample_rate: String(sampleRate),
      channels: '1',
    });

    const unique = Array.from(
      new Set(keyterms.filter((t) => t && t.length <= 40)),
    ).slice(0, 100);
    unique.forEach((t) => params.append('keyterm', t));

    return `wss://api.deepgram.com/v1/listen?${params.toString()}`;
  }

  createDeepgramSocket(
    url: string,
    onTranscript: (event: DeepgramResult) => void,
    onError: (err: Error) => void,
    onClose: () => void,
  ): WebSocket {
    const ws = new WebSocket(url, {
      headers: { Authorization: `Token ${this.apiKey}` },
    });
    ws.on('message', (data) => {
      try {
        const parsed = JSON.parse(data.toString()) as DeepgramResult;
        this.logger.log(`[DG] message type=${parsed.type} is_final=${parsed.is_final}`);
        onTranscript(parsed);
      } catch (e) {
        this.logger.warn(`Bad Deepgram message: ${(e as Error).message}`);
      }
    });
    ws.on('error', onError);
      //ws.on('close', onClose);
      ws.on('close', (code, reason) => {
      this.logger.error(`[DG] closed code=${code} reason=${reason.toString()}`);
    });
    return ws;
  }

  async ensureTranscript(roomId: string): Promise<string> {
    let transcript = await this.prisma.videoTranscript.findFirst({
      where: { roomId, endedAt: null },
      orderBy: { startedAt: 'desc' },
    });
    if (!transcript) {
      transcript = await this.prisma.videoTranscript.create({
        data: { roomId, language: this.language, model: this.model },
      });
    }
    return transcript.id;
  }

  async saveSegment(
    transcriptId: string,
    data: {
      content: string;
      startMs: number;
      endMs: number;
      confidence: number;
      speakerLabel: number | null;
      isFinal: boolean;
    },
  ): Promise<void> {
    await this.prisma.videoTranscriptSegment.create({
      data: {
        transcriptId,
        content: data.content,
        startMs: Math.round(data.startMs),
        endMs: Math.round(data.endMs),
        confidence: data.confidence,
        speakerLabel: data.speakerLabel,
        isFinal: data.isFinal,
      },
    });
  }

  async endTranscript(transcriptId: string): Promise<void> {
    await this.prisma.videoTranscript.update({
      where: { id: transcriptId },
      data: { endedAt: new Date() },
    });
  }

  async getKeytermsForRoom(roomId: string): Promise<string[]> {
    const room = await this.prisma.videoRoom.findUnique({
      where: { id: roomId },
      include: { participants: { include: { user: true } } },
    });
    const terms = new Set<string>(['Меридиан', 'PMCompany']);
    room?.participants.forEach((p) => {
      if (p.user.firstName) terms.add(p.user.firstName);
      if (p.user.lastName) terms.add(p.user.lastName);
    });
    return Array.from(terms).slice(0, 100);
  }
}
