import { useState } from 'react';
import { useMutation } from '@tanstack/react-query';
import { apiPost } from '../lib/api';
import type { VideoRoom } from '../pages/RoomsPage';

interface Props {
  open: boolean;
  onClose: () => void;
  onCreated: (room: VideoRoom) => void;
}

export function CreateRoomModal({ open, onClose, onCreated }: Props) {
  const [displayName, setDisplayName] = useState('');
  const [description, setDescription] = useState('');
  const [maxParticipants, setMaxParticipants] = useState(10);

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<VideoRoom>('/video/rooms', {
        displayName,
        description: description || undefined,
        maxParticipants,
      }),
    onSuccess: (room) => {
      setDisplayName('');
      setDescription('');
      setMaxParticipants(10);
      onCreated(room);
    },
  });

  if (!open) return null;

  return (
    <>
      <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,.5)' }}>
        <div className="modal-dialog">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">Создать комнату</h5>
              <button type="button" className="btn-close" onClick={onClose} />
            </div>
            <div className="modal-body">
              {mutation.isError && (
                <div className="alert alert-danger">
                  {(mutation.error as Error).message}
                </div>
              )}
              <div className="mb-3">
                <label className="form-label">Название</label>
                <input
                  className="form-control"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  maxLength={120}
                  placeholder="Планёрка отдела продаж"
                />
              </div>
              <div className="mb-3">
                <label className="form-label">Описание (опционально)</label>
                <textarea
                  className="form-control"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  rows={2}
                />
              </div>
              <div className="mb-3">
                <label className="form-label">
                  Максимум участников: {maxParticipants}
                </label>
                <input
                  type="range"
                  className="form-range"
                  min={2}
                  max={10}
                  value={maxParticipants}
                  onChange={(e) => setMaxParticipants(Number(e.target.value))}
                />
                <div className="form-text">
                  До 4 участников — стабильно (P2P). Больше — с задержками.
                </div>
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onClose}>Отмена</button>
              <button
                className="btn btn-primary"
                disabled={mutation.isPending || displayName.trim().length < 2}
                onClick={() => mutation.mutate()}
              >
                {mutation.isPending ? 'Создание…' : 'Создать'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}