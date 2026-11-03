import { useQuery } from '@tanstack/react-query';
import {
  PieChart, Pie, Cell, BarChart, Bar, XAxis, YAxis, Tooltip, Legend,
  LineChart, Line, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { apiGet } from '../lib/api';

interface Stats {
  byStatus: { name: string; value: number }[];
  byPriority: { name: string; value: number }[];
  byAssignee: { name: string; count: number }[];
  timeline: { date: string; count: number }[];
  overdue: number;
  total: number;
}

const COLORS = ['#0d6efd', '#198754', '#ffc107', '#dc3545', '#6c757d'];

export function DashboardPage() {
  const { data, isLoading, error } = useQuery({
    queryKey: ['tasks-stats'],
    queryFn: () => apiGet<Stats>('/tasks/stats'),
  });

  if (isLoading) return <div className="p-4">Загрузка...</div>;
  if (error) return <div className="alert alert-danger m-4">{(error as Error).message}</div>;
  if (!data) return null;

  return (
    <div>
      <h4 className="mb-3">Дашборд</h4>

      {/* KPI-карточки */}
      <div className="row g-3 mb-4">
        <div className="col-md-3">
          <div className="card text-center">
            <div className="card-body">
              <div className="h3 mb-0">{data.total}</div>
              <div className="text-muted small">Всего задач</div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card text-center">
            <div className="card-body">
              <div className="h3 mb-0 text-warning">{data.overdue}</div>
              <div className="text-muted small">Просрочено</div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card text-center">
            <div className="card-body">
              <div className="h3 mb-0 text-primary">{data.byStatus.find((s) => s.name === 'В процессе')?.value ?? 0}</div>
              <div className="text-muted small">В процессе</div>
            </div>
          </div>
        </div>
        <div className="col-md-3">
          <div className="card text-center">
            <div className="card-body">
              <div className="h3 mb-0 text-success">{data.byStatus.find((s) => s.name === 'Готово')?.value ?? 0}</div>
              <div className="text-muted small">Готово</div>
            </div>
          </div>
        </div>
      </div>

      <div className="row g-4">
        {/* Статусы (Pie) */}
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Статусы</div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={300}>
                <PieChart>
                  <Pie data={data.byStatus} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={100} label>
                    {data.byStatus.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip /><Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Приоритеты (Bar) */}
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Приоритеты</div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.byPriority}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" /><YAxis allowDecimals={false} /><Tooltip />
                  <Bar dataKey="value" fill="#0d6efd" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Нагрузка по исполнителям (Bar horizontal) */}
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Нагрузка по исполнителям</div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={300}>
                <BarChart data={data.byAssignee} layout="vertical">
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={150} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#198754" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>

        {/* Динамика закрытия (Line) */}
        <div className="col-lg-6">
          <div className="card h-100">
            <div className="card-header">Динамика закрытия</div>
            <div className="card-body">
              <ResponsiveContainer width="100%" height={300}>
                <LineChart data={data.timeline}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" /><YAxis allowDecimals={false} /><Tooltip />
                  <Line type="monotone" dataKey="count" stroke="#0d6efd" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}