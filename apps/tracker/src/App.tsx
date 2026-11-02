import { AppHeader } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { BoardPage } from './pages/BoardPage';

export function App() {
  return (
    <div className="app-wrapper">
      <AppHeader />
      <main className="app-main" style={{ marginLeft: 0 }}>
        <BoardPage />
      </main>
      <AppFooter />
    </div>
  );
}