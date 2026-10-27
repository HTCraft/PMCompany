export interface TranscriptionStartPayload {
  roomId: string;
  keyterms?: string[];
  sampleRate?: number;   // ← добавить
}

export interface TranscriptSegmentEvent {
  roomId: string;
  segment: {
    content: string;
    startMs: number;
    endMs: number;
    confidence: number;
    speakerLabel: number | null;
    isFinal: boolean;
  };
}

export interface TranscriptionStatusEvent {
  roomId: string;
  status: 'started' | 'stopped' | 'error';
  message?: string;
}
