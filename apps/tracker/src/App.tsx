import { useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { BoardPage } from './pages/BoardPage';
import { GanttPage } from './pages/GanttPage';
import { DashboardPage } from './pages/DashboardPage';

type Tab = 'board' | 'gantt' | 'dashboard';

function parseTab(): Tab {
  const hash = window.location.hash.replace(/^#/, '');
  if (hash === 'gantt') return 'gantt';
  if (hash === 'dashboard') return 'dashboard';
  return 'board';
}

export function App() {
  const [tab, setTab] = useState<Tab>(parseTab);

  useEffect(() => {
    const onHash = () => setTab(parseTab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  function go(next: Tab) {
    window.location.hash = next === 'board' ? '' : next;
    setTab(next);
  }

  return (
    <div className="app-wrapper">
      <AppHeader />
      <main className="app-main" style={{ marginLeft: 0 }}>
        <div className="app-content-header">
          <div className="container-fluid">
            <ul className="nav nav-tabs">
              <li className="nav-item">
                <button className={`nav-link ${tab === 'board' ? 'active' : ''}`} onClick={() => go('board')}>
                  <i className="bi bi-kanban me-1" /> Доска
                </button>
              </li>
              <li className="nav-item">
                <button className={`nav-link ${tab === 'gantt' ? 'active' : ''}`} onClick={() => go('gantt')}>
                  <i className="bi bi-bar-chart-steps me-1" /> Gantt
                </button>
              </li>
              <li className="nav-item">
                <button className={`nav-link ${tab === 'dashboard' ? 'active' : ''}`} onClick={() => go('dashboard')}>
                  <i className="bi bi-pie-chart me-1" /> Дашборд
                </button>
              </li>
            </ul>
          </div>
        </div>
        <div className="app-content">
          <div className="container-fluid">
            {tab === 'board' && <BoardPage />}
            {tab === 'gantt' && <GanttPage />}
            {tab === 'dashboard' && <DashboardPage />}
          </div>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}
