import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet, apiPost } from '../lib/api';
import { getVideoSocket, disconnectVideoSocket } from '../lib/socket';
import {
  getTranscriptionSocket,
  disconnectTranscriptionSocket,
} from '../lib/transcription';
import { PeerConnection } from '../lib/webrtc';
import { VideoTile } from '../components/VideoTile';
import { TranscriptPanel } from '../components/TranscriptPanel';
import { getCurrentUser } from '../lib/auth';
import { showToast } from '../lib/toast';
import type { Socket } from 'socket.io-client';
import type { VideoRoom } from './RoomsPage';



interface Props {
  roomId: string;
}

export function RoomPage({ roomId }: Props) {
  const currentUser = getCurrentUser();

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerStates, setPeerStates] = useState<Record<string, RTCPeerConnectionState>>({});
  const [connected, setConnected] = useState(false);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [transcriptionActive, setTranscriptionActive] = useState(false);
  const [transcriptionSocket, setTranscriptionSocket] = useState<Socket | null>(null);

  // Все ref — на верхнем уровне компонента (Rules of Hooks)
  const peersRef = useRef<Map<string, PeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const transcriptionStreamRef = useRef<MediaStream | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const workletNodeRef = useRef<AudioWorkletNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);

  const { data: room, isLoading, error } = useQuery({
    queryKey: ['video-room', roomId],
    queryFn: () =>
      apiGet<VideoRoom & { participants: { userId: string }[] }>(
        `/video/rooms/${roomId}`,
      ),
  });

  const isHost = Boolean(room && currentUser && room.creatorId === currentUser.id);

  // ============================================================
  // Основной useEffect: getUserMedia + WebRTC (/video namespace)
  // deps: [roomId] — один раз на комнату
  // ============================================================
  useEffect(() => {
    let cancelled = false;

    (async () => {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: true,
        });
      } catch (e) {
        const err = e as DOMException;
        if (err.name === 'NotFoundError' || err.name === 'NotReadableError') {
          try {
            stream = await navigator.mediaDevices.getUserMedia({
              video: false,
              audio: true,
            });
            showToast({
              variant: 'warning',
              title: 'Камера не найдена',
              body: 'Включён аудио-режим. Для видео подключите камеру и обновите страницу.',
              delay: 8000,
            });
          } catch (e2) {
            const err2 = e2 as DOMException;
            if (err2.name === 'NotFoundError') {
              showToast({
                variant: 'warning',
                title: 'Ни камера, ни микрофон не найдены.',
                body: 'Подключите устройства и обновите страницу.',
                delay: 8000,
              });
            } else if (err2.name === 'NotReadableError') {
              showToast({
                variant: 'warning',
                title: 'Устройство занято',
                body: 'Закройте Zoom/Teams/Skype и обновите страницу.',
              });
            } else {
              showToast({
                variant: 'warning',
                title: 'Не удалось получить доступ к медиа.',
                body: 'Подключите устройства и обновите страницу.',
                delay: 8000,
              });
            }
            return;
          }
        } else if (err.name === 'NotAllowedError') {
          showToast({
            variant: 'danger',
            title: 'Доступ запрещён',
            body: 'Разрешите камеру/микрофон в настройках браузера (иконка замка).',
          });
          return;
        } else {
          showToast({ variant: 'danger', title: 'Ошибка медиа', body: err.name });
          return;
        }
      }

      if (cancelled) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      localStreamRef.current = stream;
      setLocalStream(stream);

      try {
        await apiPost(`/video/rooms/${roomId}/join`, {});
      } catch (e) {
        showToast({
          variant: 'warning',
          title: 'Не удалось присоединиться',
          body: (e as Error).message,
        });
      }

      const socket = getVideoSocket();

      const ensurePeer = (userId: string): PeerConnection => {
        let peer = peersRef.current.get(userId);
        if (!peer) {
          peer = new PeerConnection(userId, localStreamRef.current!, {
            onTrack: (uid, remoteStream) => {
              setRemoteStreams((prev) => ({ ...prev, [uid]: remoteStream }));
            },
            onIceCandidate: (uid, candidate) => {
              socket.emit('ice-candidate', {
                roomId,
                targetUserId: uid,
                candidate,
              });
            },
            onConnectionStateChange: (uid, state) => {
              setPeerStates((prev) => ({ ...prev, [uid]: state }));
            },
          });
          peersRef.current.set(userId, peer);
        }
        return peer;
      };

      socket.on('connect', () => {
        setConnected(true);
        socket.emit('join-room', { roomId });
      });
      socket.on('disconnect', () => setConnected(false));

      socket.on('participant-joined', async (e: { userId: string }) => {
        if (e.userId === currentUser?.id) return;
        const peer = ensurePeer(e.userId);
        const offer = await peer.createOffer();
        socket.emit('offer', { roomId, targetUserId: e.userId, sdp: offer });
      });

      socket.on('participant-left', (e: { userId: string }) => {
        const peer = peersRef.current.get(e.userId);
        if (peer) {
          peer.close();
          peersRef.current.delete(e.userId);
        }
        setRemoteStreams((prev) => {
          const next = { ...prev };
          delete next[e.userId];
          return next;
        });
        setPeerStates((prev) => {
          const next = { ...prev };
          delete next[e.userId];
          return next;
        });
      });

      socket.on(
        'offer',
        async (e: {
          roomId: string;
          fromUserId: string;
          sdp: RTCSessionDescriptionInit;
        }) => {
          const peer = ensurePeer(e.fromUserId);
          const answer = await peer.handleOffer(e.sdp);
          socket.emit('answer', {
            roomId,
            targetUserId: e.fromUserId,
            sdp: answer,
          });
        },
      );

      socket.on(
        'answer',
        async (e: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
          const peer = peersRef.current.get(e.fromUserId);
          if (peer) await peer.handleAnswer(e.sdp);
        },
      );

      socket.on(
        'ice-candidate',
        async (e: {
          fromUserId: string;
          candidate: RTCIceCandidateInit;
        }) => {
          const peer = peersRef.current.get(e.fromUserId);
          if (peer) await peer.handleIceCandidate(e.candidate);
        },
      );

      socket.connect();
    })();

    return () => {
      cancelled = true;

      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          /* ignore */
        }
      }
      mediaRecorderRef.current = null;

      // Остановить отдельный поток транскрипта
      transcriptionStreamRef.current?.getTracks().forEach((t) => t.stop());
      transcriptionStreamRef.current = null;

            // AudioWorklet cleanup (для транскрипта)
      workletNodeRef.current?.disconnect();
      workletNodeRef.current = null;

      sourceNodeRef.current?.disconnect();
      sourceNodeRef.current = null;

      const ctx = audioContextRef.current;
      if (ctx && ctx.state !== 'closed') {
        ctx.close().catch(() => undefined);
      }
      audioContextRef.current = null;

      const tsock = getTranscriptionSocket();
      if (tsock.connected) {
        tsock.emit('transcription:stop');
      }
      tsock.removeAllListeners();
      disconnectTranscriptionSocket();

      const socket = getVideoSocket();
      socket.emit('leave-room', { roomId });
      socket.removeAllListeners();
      disconnectVideoSocket();

      peersRef.current.forEach((p) => p.close());
      peersRef.current.clear();

      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      localStreamRef.current = null;

      apiPost(`/video/rooms/${roomId}/leave`, {}).catch(() => undefined);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId]);

  // ============================================================
  // Отдельный useEffect: /transcription namespace (только HOST)
  // deps: [isHost] — не перезапускает getUserMedia
  // ============================================================
  useEffect(() => {
    if (!isHost) return;

    const tsock = getTranscriptionSocket();

    const onStatus = (e: { status: string; message?: string }) => {
      if (e.status === 'error') {
        showToast({
          variant: 'danger',
          title: 'Транскрипт: ошибка',
          body: e.message ?? 'Не удалось запустить',
        });
        setTranscriptionActive(false);
      }
    };

    tsock.on('transcription:status', onStatus);
    setTranscriptionSocket(tsock);

    return () => {
      tsock.off('transcription:status', onStatus);
    };
  }, [isHost]);

  // ============================================================
  // Хендлеры
  // ============================================================
  function toggleMic() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const audio = stream.getAudioTracks()[0];
    if (audio) {
      audio.enabled = !audio.enabled;
      setMicOn(audio.enabled);
    }
  }

  function toggleCam() {
    const stream = localStreamRef.current;
    if (!stream) return;
    const video = stream.getVideoTracks()[0];
    if (video) {
      video.enabled = !video.enabled;
      setCamOn(video.enabled);
    }
  }

  async function startTranscription() {
    const tsock = getTranscriptionSocket();
    if (!tsock) {
      showToast({
        variant: 'warning',
        title: 'Транскрипт недоступен',
        body: 'Нет соединения с сервером.',
      });
      return;
    }

    // 1. Отдельный аудиопоток для транскрипта
    let audioStream: MediaStream;
    try {
      audioStream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        video: false,
      });
    } catch (e) {
      const err = e as DOMException;
      showToast({
        variant: 'danger',
        title: 'Микрофон недоступен',
        body:
          err.name === 'NotAllowedError'
            ? 'Разрешите микрофон в настройках браузера.'
            : `Ошибка: ${err.name}`,
      });
      return;
    }

    // 2. AudioContext + AudioWorklet
    let audioContext: AudioContext;
    try {
      audioContext = new AudioContext({ sampleRate: 16000 });
      const sampleRate = audioContext.sampleRate;
      console.log('[worklet] sampleRate =', sampleRate);
    } catch (e) {
      // fallback — дефолтный sample rate (48000), resample на сервере не нужен,
      // Deepgram принимает любой sample_rate для linear16
      audioContext = new AudioContext();
    }
    audioContextRef.current = audioContext;

    try {
      await audioContext.audioWorklet.addModule('/pcm-worklet.js');
    } catch (e) {
      audioStream.getTracks().forEach((t) => t.stop());
      await audioContext.close();
      audioContextRef.current = null;
      showToast({
        variant: 'danger',
        title: 'AudioWorklet недоступен',
        body: (e as Error).message,
      });
      return;
    }

    const sourceNode = audioContext.createMediaStreamSource(audioStream);
    sourceNodeRef.current = sourceNode;

    const workletNode = new AudioWorkletNode(audioContext, 'pcm-processor');
    workletNodeRef.current = workletNode;

    // 3. Float32 -> Int16 -> Socket.io (только после connect)
    workletNode.port.onmessage = (event: MessageEvent<Float32Array>) => {
      const float32 = event.data;
      if (!float32 || float32.length === 0) return;

      const int16 = new Int16Array(float32.length);
      for (let i = 0; i < float32.length; i++) {
        const s = Math.max(-1, Math.min(1, float32[i]));
        int16[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
      }

      tsock.emit('transcription:audio', int16.buffer);
    };

  sourceNode.connect(workletNode);
  // workletNode можно не подключать к destination (иначе эхо)

  // 4. Старт на сервере (Deepgram), затем — аудио
  const doStart = () => {
    const sampleRate = audioContext.sampleRate;
    console.log('[worklet] sampleRate =', sampleRate);
    try {
      tsock.emit('transcription:start', { roomId });
      transcriptionStreamRef.current = audioStream;
      setTranscriptionActive(true);
    } catch (e) {
      audioStream.getTracks().forEach((t) => t.stop());
      showToast({
        variant: 'danger',
        title: 'Не удалось начать запись',
        body: (e as Error).message,
      });
    }
  };

  if (!tsock.connected) {
    tsock.once('connect', doStart);
    tsock.connect();
  } else {
    doStart();
  }
}

  function stopTranscription() {
    // 1. Отключить worklet
    workletNodeRef.current?.disconnect();
    workletNodeRef.current = null;

    sourceNodeRef.current?.disconnect();
    sourceNodeRef.current = null;

    // 2. Закрыть AudioContext
    const ctx = audioContextRef.current;
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => undefined);
    }
    audioContextRef.current = null;

    // 3. Остановить отдельный поток
    transcriptionStreamRef.current?.getTracks().forEach((t) => t.stop());
    transcriptionStreamRef.current = null;

    // 4. Сообщить серверу
    const tsock = getTranscriptionSocket();
    if (tsock.connected) {
      tsock.emit('transcription:stop');
    }
    setTranscriptionActive(false);
  }

  // ============================================================
  // Рендер
  // ============================================================
  if (isLoading) {
    return (
      <div className="text-center py-4">
        <div className="spinner-border" />
      </div>
    );
  }
  if (error || !room) {
    return <div className="alert alert-danger">Комната не найдена</div>;
  }

  const total = 1 + Object.keys(remoteStreams).length;

  return (
    <>
      <div className="card mb-3">
        <div className="card-header d-flex justify-content-between align-items-center">
          <h5 className="mb-0">{room.displayName}</h5>
          <div className="d-flex align-items-center gap-2">
            <span
              className={`badge ${connected ? 'text-bg-success' : 'text-bg-secondary'}`}
            >
              {connected ? 'подключено' : 'отключено'}
            </span>
            <span className="badge text-bg-info">участников: {total}</span>
            {transcriptionActive && (
              <span className="badge text-bg-danger">
                <i className="bi bi-record-circle me-1" /> запись
              </span>
            )}
          </div>
        </div>
        {total > 4 && (
          <div className="alert alert-warning m-3 mb-0">
            Участников больше 4 — P2P может работать нестабильно. Для больших
            встреч потребуется SFU (в разработке).
          </div>
        )}
      </div>

      <div className="row g-3 mb-3">
        <div className="col-md-6 col-lg-4">
          <VideoTile
            stream={localStream}
            label={`${currentUser?.email ?? 'Вы'} (вы)`}
            muted
            isLocal
          />
        </div>
        {Object.entries(remoteStreams).map(([uid, stream]) => (
          <div className="col-md-6 col-lg-4" key={uid}>
            <VideoTile
              stream={stream}
              label={uid.slice(0, 8)}
              connectionState={peerStates[uid]}
            />
          </div>
        ))}
      </div>

      <div className="d-flex gap-2 flex-wrap">
        <button
          className={`btn ${micOn ? 'btn-outline-secondary' : 'btn-danger'}`}
          onClick={toggleMic}
        >
          <i className={`bi ${micOn ? 'bi-mic' : 'bi-mic-mute'} me-1`} />
          {micOn ? 'Микрофон' : 'Выкл. микрофон'}
        </button>
        <button
          className={`btn ${camOn ? 'btn-outline-secondary' : 'btn-danger'}`}
          onClick={toggleCam}
        >
          <i
            className={`bi ${camOn ? 'bi-camera-video' : 'bi-camera-video-off'} me-1`}
          />
          {camOn ? 'Камера' : 'Выкл. камера'}
        </button>

        {isHost && (
          <button
            className={`btn ${transcriptionActive ? 'btn-danger' : 'btn-outline-primary'}`}
            onClick={
              transcriptionActive ? stopTranscription : startTranscription
            }
          >
            <i
              className={`bi ${transcriptionActive ? 'bi-stop-circle' : 'bi-mic-fill'} me-1`}
            />
            {transcriptionActive ? 'Остановить транскрипт' : 'Транскрипт вкл'}
          </button>
        )}

        <a
          href="/"
          className="btn btn-outline-danger ms-auto"
          onClick={(e) => {
            e.preventDefault();
            window.history.pushState({}, '', '/');
            window.dispatchEvent(new PopStateEvent('popstate'));
          }}
        >
          <i className="bi bi-box-arrow-right me-1" /> Покинуть
        </a>
      </div>

      {isHost && (
        <TranscriptPanel
          socket={transcriptionSocket}
          roomId={roomId}
          active={transcriptionActive}
        />
      )}
    </>
  );
}
