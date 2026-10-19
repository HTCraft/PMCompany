import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiGet, apiDelete } from '../lib/api';
import { CreateRoomModal } from '../components/CreateRoomModal';
import { getCurrentUser } from '../lib/auth';
import { ConfirmModal } from '../components/ConfirmModal';
import { showToast } from '../lib/toast';

export interface VideoRoom {
  id: string;
  name: string;
  displayName: string;
  description?: string | null;
  status: 'SCHEDULED' | 'ACTIVE' | 'ENDED' | 'CANCELLED';
  maxParticipants: number;
  isLocked: boolean;
  creatorId: string;
  createdAt: string;
  creator: {
    id: string;
    email: string;
    firstName?: string | null;
    lastName?: string | null;
  };
  _count?: { participants: number };
}

export function RoomsPage() {
  const qc = useQueryClient();
  const user = getCurrentUser();
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmRoom, setConfirmRoom] = useState<VideoRoom | null>(null);

  const { data: rooms = [], isLoading, error } = useQuery({
    queryKey: ['video-rooms'],
    queryFn: () => apiGet<VideoRoom[]>('/video/rooms'),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiDelete(`/video/rooms/${id}`),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['video-rooms'] });
      showToast({ variant: 'success', title: 'Комната удалена' });
      setConfirmRoom(null);
    },
    onError: (e) => {
      showToast({
        variant: 'danger',
        title: 'Не удалось удалить комнату',
        body: (e as Error).message,
      });
    },
  });

  if (isLoading) {
    return (
      <div className="text-center py-4">
        <div className="spinner-border spinner-border-sm" role="status" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="alert alert-danger">
        Не удалось загрузить комнаты: {(error as Error).message}
      </div>
    );
  }

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3">
        <h5 className="mb-0">Комнаты</h5>
        <button
          className="btn btn-primary"
          onClick={() => setModalOpen(true)}
        >
          <i className="bi bi-plus-lg me-1" /> Создать комнату
        </button>
      </div>

      {rooms.length === 0 ? (
        <div className="card">
          <div className="card-body text-center py-5">
            <i className="bi bi-camera-video" style={{ fontSize: '3rem' }} />
            <h5 className="mt-3">Пока нет комнат</h5>
            <p className="text-muted mb-0">Создайте первую комнату — кнопка выше.</p>
          </div>
        </div>
      ) : (
        <div className="row g-3">
          {rooms.map((room) => (
            <div className="col-md-6 col-lg-4" key={room.id}>
              <div className="card h-100">
                <div className="card-body">
                  <div className="d-flex justify-content-between">
                    <h5 className="card-title mb-1">{room.displayName}</h5>
                    <span className={`badge ${
                      room.status === 'ACTIVE' ? 'text-bg-success'
                        : room.status === 'ENDED' ? 'text-bg-secondary'
                        : room.status === 'CANCELLED' ? 'text-bg-danger'
                        : 'text-bg-info'
                    }`}>{room.status}</span>
                  </div>
                  {room.description && (
                    <p className="text-muted small mb-2">{room.description}</p>
                  )}
                  <div className="small text-muted mb-3">
                    <i className="bi bi-person me-1" />
                    {room._count?.participants ?? 0} / {room.maxParticipants}
                    {room.isLocked && (
                      <span className="ms-2"><i className="bi bi-lock" /> закрыта</span>
                    )}
                  </div>
                  <div className="d-flex gap-2">
                    <a
                      href={`/room/${room.id}`}
                      className="btn btn-sm btn-primary"
                      onClick={(e) => {
                        e.preventDefault();
                        window.history.pushState({}, '', `/room/${room.id}`);
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }}
                    >
                      Войти
                    </a>
                    {(room.creatorId === user?.id || user?.permissions?.includes('video.room.manage')) && (
                      <button
                        className="btn btn-sm btn-outline-danger"
                        onClick={() => setConfirmRoom(room)}
                      >
                        <i className="bi bi-trash" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

    <CreateRoomModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onCreated={() => {
          setModalOpen(false);
          qc.invalidateQueries({ queryKey: ['video-rooms'] });
        }}
      />

      {/* ← ВОТ СЮДА, последним элементом во фрагменте */}
      <ConfirmModal
        open={!!confirmRoom}
        title="Удалить комнату?"
        body={
          confirmRoom
            ? `Комната «${confirmRoom.displayName}» будет удалена вместе с транскриптами. Это действие необратимо.`
            : undefined
        }
        confirmText="Удалить"
        variant="danger"
        busy={deleteMutation.isPending}
        onConfirm={() => confirmRoom && deleteMutation.mutate(confirmRoom.id)}
        onCancel={() => setConfirmRoom(null)}
      />
    </>
  );
}
