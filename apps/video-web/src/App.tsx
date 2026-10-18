import { AppHeader } from './components/AppHeader';
import { AppFooter } from './components/AppFooter';
import { RoomsPage } from './pages/RoomsPage';

export function App() {
  return (
    <div className="app-wrapper">
      <AppHeader />
      <main className="app-main" style={{ marginLeft: 0 }}>
        <div className="app-content-header">
          <div className="container-fluid">
            <div className="row">
              <div className="col-sm-6">
                <h3 className="mb-0">Видеоконференции</h3>
              </div>
              <div className="col-sm-6">
                <ol className="breadcrumb float-sm-end">
                  <li className="breadcrumb-item">
                    <a href={import.meta.env.VITE_WEB_URL || '/'}>Главная</a>
                  </li>
                  <li className="breadcrumb-item active">Видеоконференции</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
        <div className="app-content">
          <div className="container-fluid">
            <RoomsPage />
          </div>
        </div>
      </main>
      <AppFooter />
    </div>
  );
}