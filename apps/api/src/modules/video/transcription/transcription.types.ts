export interface TranscriptionStartPayload {
  roomId: string;
  keyterms?: string[];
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