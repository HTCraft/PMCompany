import { useEffect, useState } from 'react';
import { AppHeader } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { RoomsPage } from './pages/RoomsPage';
import { RoomPage } from './pages/RoomPage';
import { ToastContainer } from './components/ToastContainer';

type Route = { name: 'rooms' } | { name: 'room'; id: string };

function parseRoute(): Route {
  const m = window.location.pathname.match(/^\/room\/([^/]+)\/?$/);
  if (m) return { name: 'room', id: m[1] };
  return { name: 'rooms' };
}

export function App() {
  const [route, setRoute] = useState<Route>(parseRoute);

  useEffect(() => {
    const onPop = () => setRoute(parseRoute());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const title =
    route.name === 'room' ? 'Комната' : 'Видеоконференции';
  const WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';

  return (
    <div className="app-wrapper">
      <AppHeader />
      <main className="app-main" style={{ marginLeft: 0 }}>
        <div className="app-content-header">
          <div className="container-fluid">
            <div className="row">
              <div className="col-sm-6">
                <h3 className="mb-0">{title}</h3>
              </div>
              <div className="col-sm-6">
                <ol className="breadcrumb float-sm-end">
                  <li className="breadcrumb-item">
                    <a href={`${WEB_URL}/`}>Главная</a>
                  </li>
                  <li className="breadcrumb-item">
                    <a
                      href="/"
                      onClick={(e) => {
                        e.preventDefault();
                        window.history.pushState({}, '', '/');
                        window.dispatchEvent(new PopStateEvent('popstate'));
                      }}
                    >
                      Видеоконференции
                    </a>
                  </li>
                  {route.name === 'room' && (
                    <li className="breadcrumb-item active">Комната</li>
                  )}
                </ol>
              </div>
            </div>
          </div>
        </div>
        <div className="app-content">
          <div className="container-fluid">
            {route.name === 'rooms' ? (
              <RoomsPage />
            ) : (
              <RoomPage roomId={route.id} />
            )}
          </div>
        </div>
      </main>
      <AppFooter />
      <ToastContainer />
    </div>
  );
}
