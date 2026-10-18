import { useEffect, useRef } from 'react';

interface Props {
  stream: MediaStream | null;
  label: string;
  muted?: boolean;
  isLocal?: boolean;
  connectionState?: RTCPeerConnectionState;
}

export function VideoTile({
  stream,
  label,
  muted = false,
  isLocal = false,
  connectionState,
}: Props) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    if (videoRef.current && stream) {
      videoRef.current.srcObject = stream;
    }
  }, [stream]);

  const badge =
    connectionState === 'connected'
      ? 'text-bg-success'
      : connectionState === 'connecting'
        ? 'text-bg-warning'
        : connectionState === 'failed'
          ? 'text-bg-danger'
          : 'text-bg-secondary';

  return (
    <div className="position-relative bg-dark rounded overflow-hidden" style={{ aspectRatio: '4 / 3' }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted || isLocal}
        className="w-100 h-100"
        style={{ objectFit: 'cover' }}
      />
      <div className="position-absolute bottom-0 start-0 end-0 p-2 bg-gradient" style={{ background: 'linear-gradient(transparent, rgba(0,0,0,.7))' }}>
        <div className="d-flex justify-content-between align-items-center">
          <span className="text-white small">{label}</span>
          {connectionState && !isLocal && (
            <span className={`badge ${badge}`} style={{ fontSize: '.65rem' }}>
              {connectionState}
            </span>
          )}
        </div>
      </div>
      {!stream && (
        <div className="position-absolute top-50 start-50 translate-middle text-white-50">
          <i className="bi bi-camera-video-off" style={{ fontSize: '2rem' }} />
        </div>
      )}
    </div>
  );
}