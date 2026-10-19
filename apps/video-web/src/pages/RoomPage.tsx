import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiGet, apiPost } from '../lib/api';
import { getVideoSocket, disconnectVideoSocket } from '../lib/socket';
import { PeerConnection } from '../lib/webrtc';
import { VideoTile } from '../components/VideoTile';
import { getCurrentUser } from '../lib/auth';
import type { VideoRoom } from './RoomsPage';
import { showToast } from '../lib/toast';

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
  const [mediaError] = useState<string | null>(null);

  const peersRef = useRef<Map<string, PeerConnection>>(new Map());
  const localStreamRef = useRef<MediaStream | null>(null);

  const { data: room, isLoading, error } = useQuery({
    queryKey: ['video-room', roomId],
    queryFn: () =>
      apiGet<VideoRoom & { participants: { userId: string }[] }>(
        `/video/rooms/${roomId}`,
      ),
  });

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
          // Камера не найдена/занята — пробуем только аудио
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
        console.warn('REST join failed:', e);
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

      socket.on('offer', async (e: { roomId: string; fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
        const peer = ensurePeer(e.fromUserId);
        const answer = await peer.handleOffer(e.sdp);
        socket.emit('answer', { roomId, targetUserId: e.fromUserId, sdp: answer });
      });

      socket.on('answer', async (e: { fromUserId: string; sdp: RTCSessionDescriptionInit }) => {
        const peer = peersRef.current.get(e.fromUserId);
        if (peer) await peer.handleAnswer(e.sdp);
      });

      socket.on('ice-candidate', async (e: { fromUserId: string; candidate: RTCIceCandidateInit }) => {
        const peer = peersRef.current.get(e.fromUserId);
        if (peer) await peer.handleIceCandidate(e.candidate);
      });

      socket.connect();
    })();

    return () => {
      cancelled = true;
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

  if (isLoading) {
    return <div className="text-center py-4"><div className="spinner-border" /></div>;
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
            <span className={`badge ${connected ? 'text-bg-success' : 'text-bg-secondary'}`}>
              {connected ? 'подключено' : 'отключено'}
            </span>
            <span className="badge text-bg-info">участников: {total}</span>
          </div>
        </div>
        {total > 4 && (
          <div className="alert alert-warning m-3 mb-0">
            Участников больше 4 — P2P может работать нестабильно. Для больших встреч
            потребуется SFU (в разработке).
          </div>
        )}
        {mediaError && (
          <div className="alert alert-danger m-3 mb-0">{mediaError}</div>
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

      <div className="d-flex gap-2">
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
          <i className={`bi ${camOn ? 'bi-camera-video' : 'bi-camera-video-off'} me-1`} />
          {camOn ? 'Камера' : 'Выкл. камера'}
        </button>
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
    </>
  );
}
