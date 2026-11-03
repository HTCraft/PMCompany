import { useEffect, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ReactGanttChart, type Task as GanttTask } from '@jaeungkim/gantt-chart';
import '@jaeungkim/gantt-chart/style.css';
import { apiGet } from '../lib/api';

interface ApiTask {
  id: string;
  title: string;
  startDate?: string | null;
  dueDate?: string | null;
  priority: string;
  columnId: string;
}

export function GanttPage() {
  const { data: boards, isLoading } = useQuery({
    queryKey: ['boards'],
    queryFn: () => apiGet<any[]>('/tasks/boards'),
  });

  const [tasks, setTasks] = useState<GanttTask[]>([]);

  useEffect(() => {
    const board = boards?.[0];
    if (!board) return;
    const all: ApiTask[] = [];
    for (const col of board.columns) {
      for (const t of col.tasks) all.push(t);
    }
    // Преобразуем в формат @jaeungkim/gantt-chart
    const mapped: GanttTask[] = all.map((t, i) => ({
      id: t.id,
      name: t.title,
      startDate: t.startDate ?? new Date().toISOString().slice(0, 10),
      endDate: t.dueDate ?? new Date(Date.now() + 86400000 * 3).toISOString().slice(0, 10),
      parentId: null,
      sequence: String(i + 1),
      progress: 0,
    }));
    setTasks(mapped);
  }, [boards]);

  if (isLoading) return <div className="p-4">Загрузка...</div>;
  if (!boards?.[0]) return <div className="alert alert-warning m-4">Досок нет</div>;

  return (
    <div>
      <h4 className="mb-3">Диаграмма Ганта</h4>
      <div style={{ height: '70vh' }}>
        <ReactGanttChart
          tasks={tasks}
          onTasksChange={(updated) => setTasks(updated)}
          height="100%"
          showTaskList
          defaultScale="week"
        />
      </div>
      <p className="text-muted small mt-2">
        Задачи без дат показываются с условными датами (сегодня + 3 дня). Для реального Gantt заполните startDate/dueDate через API.
      </p>
    </div>
  );
}