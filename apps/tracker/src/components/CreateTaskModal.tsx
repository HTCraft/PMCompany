import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { apiPost } from '../lib/api';

interface Task {
  id: string;
  title: string;
  description?: string;
  priority: string;
  order: number;
}

interface Props {
  open: boolean;
  onClose: () => void;
  boardId: string;
  columns: { id: string; name: string }[];
}

const PRIORITIES = [
  { value: 'LOW', label: 'Низкий' },
  { value: 'MEDIUM', label: 'Средний' },
  { value: 'HIGH', label: 'Высокий' },
  { value: 'CRITICAL', label: 'Критический' },
];

export function CreateTaskModal({ open, onClose, boardId, columns }: Props) {
  const qc = useQueryClient();
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState('MEDIUM');
  const [columnId, setColumnId] = useState(columns[0]?.id ?? '');
  const [dueDate, setDueDate] = useState('');

  const mutation = useMutation({
    mutationFn: () =>
      apiPost<Task>('/tasks', {
        boardId,
        columnId,
        title,
        description: description || undefined,
        priority,
        dueDate: dueDate || undefined,
      }),
    onSuccess: () => {
      setTitle('');
      setDescription('');
      setPriority('MEDIUM');
      setColumnId(columns[0]?.id ?? '');
      setDueDate('');
      qc.invalidateQueries({ queryKey: ['boards'] });
      onClose();
    },
    onError: (e) => alert(`Ошибка: ${(e as Error).message}`),
  });

  if (!open) return null;

  return (
    <>
      <div className="modal d-block" tabIndex={-1} style={{ background: 'rgba(0,0,0,.5)' }}>
        <div className="modal-dialog">
          <div className="modal-content">
            <div className="modal-header">
              <h5 className="modal-title">Создать задачу</h5>
              <button type="button" className="btn-close" onClick={onClose} />
            </div>
            <div className="modal-body">
              <div className="mb-3">
                <label className="form-label">Название *</label>
                <input
                  className="form-control"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Что нужно сделать?"
                  maxLength={200}
                />
              </div>

              <div className="mb-3">
                <label className="form-label">Описание</label>
                <textarea
                  className="form-control"
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </div>

              <div className="row g-3 mb-3">
                <div className="col-md-6">
                  <label className="form-label">Колонка</label>
                  <select
                    className="form-select"
                    value={columnId}
                    onChange={(e) => setColumnId(e.target.value)}
                  >
                    {columns.map((c) => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
                <div className="col-md-6">
                  <label className="form-label">Приоритет</label>
                  <select
                    className="form-select"
                    value={priority}
                    onChange={(e) => setPriority(e.target.value)}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p.value} value={p.value}>{p.label}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label">Срок (dueDate)</label>
                <input
                  type="date"
                  className="form-control"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                />
              </div>
            </div>
            <div className="modal-footer">
              <button className="btn btn-secondary" onClick={onClose}>Отмена</button>
              <button
                className="btn btn-primary"
                disabled={mutation.isPending || title.trim().length < 2}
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