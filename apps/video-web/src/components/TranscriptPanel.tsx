import { useEffect, useRef, useState } from 'react';
import type { Socket } from 'socket.io-client';

interface Segment {
  content: string;
  startMs: number;
  endMs: number;
  confidence: number;
  speakerLabel: number | null;
  isFinal: boolean;
}

interface Props {
  socket: Socket | null;
  roomId: string;
  active: boolean;
}

export function TranscriptPanel({ socket, roomId, active }: Props) {
  const [finals, setFinals] = useState<Segment[]>([]);
  const [partial, setPartial] = useState<string>('');
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!socket) return;
    const onTranscript = (data: { roomId: string; segment: Segment }) => {
      if (data.roomId !== roomId) return;
      if (data.segment.isFinal) {
        setFinals((prev) => [...prev, data.segment]);
        setPartial('');
      } else {
        setPartial(data.segment.content);
      }
    };
    socket.on('transcript', onTranscript);
    return () => {
      socket.off('transcript', onTranscript);
    };
  }, [socket, roomId]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [finals.length, partial]);

  if (!active) return null;

  return (
    <div className="card mt-3">
      <div className="card-header d-flex justify-content-between align-items-center">
        <h6 className="mb-0">
          <i className="bi bi-mic-fill me-1" /> Транскрипт
        </h6>
        <span className="badge text-bg-secondary">{finals.length} фраз</span>
      </div>
      <div
        className="card-body"
        style={{ maxHeight: '300px', overflowY: 'auto' }}
      >
        {finals.length === 0 && !partial && (
          <div className="text-muted small">Ожидание речи…</div>
        )}
        {finals.map((s, i) => (
          <div key={i} className="mb-2">
            {s.speakerLabel !== null && (
              <span className="badge text-bg-light me-1">
                Спикер {s.speakerLabel + 1}
              </span>
            )}
            <span>{s.content}</span>
          </div>
        ))}
        {partial && (
          <div className="mb-2 text-muted fst-italic">{partial}…</div>
        )}
        <div ref={bottomRef} />
      </div>
    </div>
  );
}