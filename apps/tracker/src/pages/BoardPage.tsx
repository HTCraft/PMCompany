import { useEffect, useMemo, useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import { SortableContext, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { apiGet, apiPatch } from '../lib/api';
import { getCurrentUser } from '../lib/auth';
import { CreateTaskModal } from '../components/CreateTaskModal';

interface Task { id: string; title: string; description?: string; priority: string; order: number; }
interface Column { id: string; name: string; isDone: boolean; order: number; tasks: Task[]; }
interface Board { id: string; displayName: string; columns: Column[]; }

// --- Карточка ---
function SortableTaskCard({ task, canEdit }: { task: Task; canEdit: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: task.id,
    disabled: !canEdit,
  });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.5 : 1 };
  const badgeColor = task.priority === 'CRITICAL' ? 'text-bg-danger' : task.priority === 'HIGH' ? 'text-bg-warning' : task.priority === 'LOW' ? 'text-bg-info' : 'text-bg-secondary';

  return (
    <div ref={setNodeRef} style={style} {...attributes} {...(canEdit ? listeners : {})}
      className={`bg-body border rounded p-2 shadow-sm mb-2 ${canEdit ? 'cursor-grab' : 'cursor-default'}`}>
      <div className="fw-bold mb-1">{task.title}</div>
      {task.description && <div className="small text-muted mb-2">{task.description}</div>}
      <span className={`badge ${badgeColor}`}>{task.priority}</span>
    </div>
  );
}

// --- Оверлей (без хуков) ---
function TaskCardOverlay({ task }: { task: Task }) {
  return (
    <div className="bg-body border rounded p-2 shadow">
      <div className="fw-bold mb-1">{task.title}</div>
      <span className="badge text-bg-secondary">{task.priority}</span>
    </div>
  );
}

// --- Колонка ---
function KanbanColumn({ column, tasks, canEdit }: { column: Column; tasks: Task[]; canEdit: boolean }) {
  const { setNodeRef } = useSortable({ id: column.id, disabled: !canEdit });
  return (
    <div ref={setNodeRef} className="bg-body-secondary rounded p-3" style={{ minWidth: '280px', maxWidth: '280px' }}>
      <h5 className="mb-3 d-flex justify-content-between align-items-center">
        {column.name}
        <span className="badge text-bg-secondary rounded-pill">{tasks.length}</span>
      </h5>
      <SortableContext items={tasks.map((t) => t.id)}>
        <div className="d-flex flex-column">
          {tasks.map((task) => <SortableTaskCard key={task.id} task={task} canEdit={canEdit} />)}
          {tasks.length === 0 && <div className="text-muted small text-center py-3 border rounded border-dashed">Нет задач</div>}
        </div>
      </SortableContext>
    </div>
  );
}

// --- Главный компонент ---
export function BoardPage() {
  const qc = useQueryClient();
  const user = getCurrentUser();
  const canEdit = user?.permissions?.includes('tasks.update.any') || user?.permissions?.includes('tasks.update.own') || false;

  // ЛОКАЛЬНОЕ СОСТОЯНИЕ (главный буфер для рендера)
  const [localColumns, setLocalColumns] = useState<Column[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [modalOpen, setModalOpen] = useState(false);
  const [boardName, setBoardName] = useState('');

  const { data: boards, isLoading, error } = useQuery({
    queryKey: ['boards'],
    queryFn: () => apiGet<Board[]>('/tasks/boards'),
  });

  // Синхронизация: при загрузке/обновлении данных из кэша — копируем в локальное состояние
  useEffect(() => {
    const board = boards?.[0];
    if (board) {
      setLocalColumns(board.columns);
      setBoardName(board.displayName);
    }
  }, [boards]);

  // Плоский список задач для поиска при дропе
  const allTasks = useMemo(() => {
    const map = new Map<string, { task: Task; columnId: string }>();
    localColumns.forEach((col) => col.tasks.forEach((t) => map.set(t.id, { task: t, columnId: col.id })));
    return map;
  }, [localColumns]);

  const moveMutation = useMutation({
    mutationFn: (vars: { taskId: string; toColumnId: string; newOrder: number }) =>
      apiPatch(`/tasks/${vars.taskId}/move`, { toColumnId: vars.toColumnId, newOrder: vars.newOrder }),
    onError: (e) => {
      alert(`Не удалось переместить: ${(e as Error).message}`);
      qc.invalidateQueries({ queryKey: ['boards'] }); // откат через перезагрузку
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['boards'] }), // фоновая синхронизация
  });

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  function handleDragStart(event: DragStartEvent) {
    setActiveId(String(event.active.id));
  }

  function handleDragEnd(event: DragEndEvent) {
    const { active, over } = event;
    setActiveId(null);
    if (!over) return;

    const activeTask = allTasks.get(String(active.id));
    if (!activeTask) return;

    const overId = String(over.id);
    let toColumnId: string;
    let newOrder: number;

    if (allTasks.has(overId)) {
      const overTask = allTasks.get(overId)!;
      toColumnId = overTask.columnId;
      if (activeTask.columnId === toColumnId) {
        const col = localColumns.find((c) => c.id === toColumnId)!;
        const oldIndex = col.tasks.findIndex((t) => t.id === active.id);
        const newIndex = col.tasks.findIndex((t) => t.id === overId);
        if (oldIndex === newIndex) return;
        newOrder = newIndex;
      } else {
        const targetCol = localColumns.find((c) => c.id === toColumnId)!;
        newOrder = targetCol.tasks.findIndex((t) => t.id === overId);
      }
    } else {
      const targetCol = localColumns.find((c) => c.id === overId);
      if (!targetCol) return;
      toColumnId = targetCol.id;
      newOrder = targetCol.tasks.length;
    }

    // 1. СРАЗУ обновляем локальное состояние (карточка встаёт на место, без отскока)
    setLocalColumns((prev) => {
      const next = prev.map((c) => ({ ...c, tasks: [...c.tasks] }));
      let movedTask: Task | undefined;
      for (const col of next) {
        const idx = col.tasks.findIndex((t) => t.id === active.id);
        if (idx !== -1) { movedTask = col.tasks[idx]; col.tasks.splice(idx, 1); break; }
      }
      if (!movedTask) return prev;
      const target = next.find((c) => c.id === toColumnId);
      if (target) target.tasks.splice(newOrder, 0, movedTask);
      return next;
    });

    // 2. Параллельно отправляем на сервер
    moveMutation.mutate({ taskId: String(active.id), toColumnId, newOrder });
  }

  if (isLoading) return <div className="p-4">Загрузка...</div>;
  if (error) return <div className="alert alert-danger m-4">{(error as Error).message}</div>;
  if (!boards || boards.length === 0) return <div className="alert alert-warning m-4">Досок нет</div>;

  const activeTask = activeId ? allTasks.get(activeId)?.task : null;

  return (
    <div className="app-content">
      <div className="container-fluid">
        <h3 className="mb-4">{boardName}</h3>
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="d-flex gap-3" style={{ overflowX: 'auto', paddingBottom: '1rem' }}>
            {localColumns.map((col) => <KanbanColumn key={col.id} column={col} tasks={col.tasks} canEdit={canEdit} />)}
          </div>
          <div className="d-flex justify-content-between align-items-center mb-4">
            <h3 className="mb-0">{boardName}</h3>
            {canEdit && (
              <button className="btn btn-primary" onClick={() => setModalOpen(true)}>
                <i className="bi bi-plus-lg me-1" /> Создать задачу
              </button>
            )}
          </div>
          <DragOverlay>{activeTask ? <TaskCardOverlay task={activeTask} /> : null}</DragOverlay>
        </DndContext>
        {canEdit && (
          <CreateTaskModal
            open={modalOpen}
            onClose={() => setModalOpen(false)}
            boardId={boards?.[0]?.id ?? ''}
            columns={localColumns.map((c) => ({ id: c.id, name: c.name }))}
          />
        )}
      </div>
    </div>
  );
}
