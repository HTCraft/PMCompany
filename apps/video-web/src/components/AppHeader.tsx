import { useEffect, useState } from 'react';
import { getCurrentUser, setCurrentUser } from '../lib/auth';
import { apiPost } from '../lib/api';
import { getTheme, toggleTheme } from '../lib/theme';

const WEB_URL = import.meta.env.VITE_WEB_URL || 'http://localhost:5173';

export function AppHeader() {
  const user = getCurrentUser();
    const [theme, setTheme] = useState<'light' | 'dark'>(() => getTheme());

  useEffect(() => {
    setTheme(getTheme());
  }, []);

  function onToggleTheme(e: React.MouseEvent) {
    e.preventDefault();
    toggleTheme();
    setTheme(getTheme());
  }

  async function onLogout(e: React.MouseEvent) {
    e.preventDefault();
    try {
      await apiPost('/auth/logout', {});
    } catch {
      /* ignore */
    }
    setCurrentUser(null);
    window.location.href = `${WEB_URL}/login.html`;
  }

  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.email ||
    'Пользователь';

  return (
    <nav className="app-header navbar navbar-expand bg-body">
      <div className="container-fluid">
        <ul className="navbar-nav">
          <li className="nav-item">
            <a className="navbar-brand" href={`${WEB_URL}/`}>
              <strong>Меридиан</strong>
            </a>
          </li>
        </ul>

        <ul className="navbar-nav me-auto d-none d-md-flex">
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/`}>Главная</a>
          </li>
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/forum.html`}>Форум</a>
          </li>
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/classifieds.html`}>Объявления</a>
          </li>
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/chat.html`}>Чат</a>
          </li>
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/tickets.html`}>Заявки</a>
          </li>
          <li className="nav-item">
            <a className="nav-link" href={`${WEB_URL}/profile.html`}>Профиль</a>
          </li>
          <li className="nav-item">
            <a className="nav-link active" href="#">Видеоконференции</a>
          </li>
        </ul>

        <ul className="navbar-nav ms-auto align-items-center">
          <li className="nav-item">
            <a
              className="nav-link"
              href="#"
              onClick={onToggleTheme}
              title="Переключить тему"
            >
              <i
                className={
                  theme === 'dark' ? 'bi bi-sun-fill' : 'bi bi-moon-stars-fill'
                }
              ></i>
            </a>
          </li>

          <li className="nav-item dropdown">
            <a
              className="nav-link dropdown-toggle"
              href="#"
              role="button"
              data-bs-toggle="dropdown"
              data-bs-strategy="fixed"
            >
              <span className="d-flex align-items-center gap-2">
                <i className="bi bi-person-circle"></i>
                <span className="d-none d-md-inline">{displayName}</span>
              </span>
            </a>
            <ul className="dropdown-menu dropdown-menu-end">
              <li>
                <a className="dropdown-item" href={`${WEB_URL}/profile.html`}>
                  <i className="bi bi-person me-2"></i> Профиль
                </a>
              </li>
              <li>
                <a className="dropdown-item" href={`${WEB_URL}/my-listings.html`}>
                  <i className="bi bi-card-list me-2"></i> Мои объявления
                </a>
              </li>
              <li><hr className="dropdown-divider" /></li>
              <li>
                <button
                  type="button"
                  className="dropdown-item"
                  onClick={onLogout}
                >
                  <i className="bi bi-box-arrow-right me-2"></i> Выйти
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </nav>
  );
}
