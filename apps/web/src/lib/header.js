import { getCurrentUser, isAuthenticated, setCurrentUser } from './auth.js';
import { apiGet, apiPost, tryRefresh } from './api.js';
import { escapeHtml } from './format.js';
import { initThemeToggle } from './theme.js';
import { Dropdown } from 'bootstrap';
import { renderNotificationsBell, initNotificationsWidget  } from './notifications-widget.js';
import { renderAvatar } from './avatar.js';
import { refreshCounters } from './counters.js';

/**
 * Возвращает HTML верхнего header.
 *
 * @param {Object} options
 * @param {string} options.active — 'home' | 'forum' | 'classifieds' | 'profile' | 'my-listings' | null
 * @param {boolean} options.withSidebarToggle — показывать гамбургер для sidebar
 * @param {boolean} options.withAppHeader — использовать AdminLTE-класс app-header (container-fluid)
 */
export function buildHeaderHtml({
  active = null,
  withSidebarToggle = false,
  withAppHeader = false,
} = {}) {
  const navClass = withAppHeader
    ? 'app-header navbar navbar-expand bg-body'
    : 'navbar navbar-expand-lg bg-body border-bottom';

  const containerClass = withAppHeader ? 'container-fluid' : 'container';

  const cls = (key) => (active === key ? 'nav-link active' : 'nav-link');

  const sidebarToggle = withSidebarToggle
    ? `
      <li class="nav-item">
        <a class="nav-link" data-lte-toggle="sidebar" href="#" role="button">
          <i class="bi bi-list"></i>
        </a>
      </li>
    `
    : '';

  return `
    <nav class="${navClass}">
      <div class="${containerClass}">
        <ul class="navbar-nav">
          ${sidebarToggle}
          <li class="nav-item">
            <a class="navbar-brand" href="/"><strong>Проект</strong></a>
          </li>
        </ul>

        <ul class="navbar-nav me-auto d-none d-md-flex">
          <li class="nav-item">
            <a class="${cls('home')}" href="/">Главная</a>
          </li>
          <li class="nav-item">
            <a class="${cls('forum')}" href="/forum.html">Форум</a>
          </li>
          <li class="nav-item">
            <a class="${cls('classifieds')}" href="/classifieds.html">Объявления</a>
          </li>
        </ul>

        <ul class="navbar-nav ms-auto align-items-center">
          <li class="nav-item">
            <a class="nav-link" href="#" id="theme-toggle" title="Переключить тему">
              <i class="bi bi-moon-stars-fill"></i>
            </a>
          </li>
          ${renderNotificationsBell()}
          <li class="nav-item dropdown">
            <a class="nav-link dropdown-toggle" href="#" role="button"
               data-bs-toggle="dropdown" data-bs-strategy="fixed">
              ${renderUserLabel()}
            </a>
            <ul class="dropdown-menu dropdown-menu-end">
              ${renderUserMenu()}
            </ul>
          </li>
        </ul>
      </div>
    </nav>
  `;
}

function renderUserLabel() {
  if (!isAuthenticated()) {
    return '<i class="bi bi-person"></i>';
  }
  const user = getCurrentUser();
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.email ||
    'Пользователь';

  const avatar = renderAvatar(user, { size: 28, imageSize: 'small' });

  return `
    <span class="d-flex align-items-center gap-2">
      ${avatar}
      <span class="d-none d-md-inline">${escapeHtml(displayName)}</span>
    </span>
  `;
}

function renderUserMenu() {
  if (!isAuthenticated()) {
    return `
      <li><a class="dropdown-item" href="/login.html">
        <i class="bi bi-box-arrow-in-right me-2"></i> Войти
      </a></li>
      <li><a class="dropdown-item" href="/register.html">
        <i class="bi bi-person-plus me-2"></i> Регистрация
      </a></li>
    `;
  }

  return `
    <li><h6 class="dropdown-header">Новое</h6></li>
    <li>
      <a class="dropdown-item d-flex align-items-center" href="/chat.html">
        <i class="bi bi-chat-dots me-2"></i>
        <span>Сообщения чата</span>
        <span class="badge text-bg-primary ms-auto" id="counter-chat" style="display: none;">0</span>
      </a>
    </li>
    <li>
      <a class="dropdown-item d-flex align-items-center" href="/forum.html">
        <i class="bi bi-chat-square-text me-2"></i>
        <span>Новые темы форума</span>
        <span class="badge text-bg-primary ms-auto" id="counter-forum" style="display: none;">0</span>
      </a>
    </li>
    <li>
      <a class="dropdown-item d-flex align-items-center" href="/classifieds.html">
        <i class="bi bi-megaphone me-2"></i>
        <span>Новые объявления</span>
        <span class="badge text-bg-primary ms-auto" id="counter-classifieds" style="display: none;">0</span>
      </a>
    </li>
    <li><hr class="dropdown-divider"></li>
    <li><a class="dropdown-item" href="/profile.html">
      <i class="bi bi-person me-2"></i> Профиль
    </a></li>
    <li><a class="dropdown-item" href="/my-listings.html">
      <i class="bi bi-card-list me-2"></i> Мои объявления
    </a></li>
    <li><hr class="dropdown-divider"></li>
    <li>
      <button type="button" class="dropdown-item" id="nav-logout">
        <i class="bi bi-box-arrow-right me-2"></i> Выйти
      </button>
    </li>
  `;
}

/**
 * Привязывает обработчики к header после рендера.
 */
export async function bindHeaderEvents(root = document) {
  initThemeToggle();
  await refreshCounters();

  const logoutBtn = root.querySelector('#nav-logout');
  if (logoutBtn) {
    logoutBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      try { await apiPost('/auth/logout', {}); } catch { /* ignore */ }
      window.location.href = '/login.html';
    });
  }

  root.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el) => {
    if (Dropdown.getInstance(el)) return;
    const dd = new Dropdown(el);
    el.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      dd.toggle();
    }, true);
  });

  try {
    await initNotificationsWidget();
  } catch (e) {
    console.warn('Не удалось инициализировать уведомления:', e);
  }

  // Счётчики «Новое» для дропдауна. Пока — заглушка 0,
  // скрывающая бейджи. Этап 2.2 подключит GET /api/me/counters.
  try {
    await refreshCounters();
  } catch (e) {
    console.warn('Не удалось обновить счётчики:', e);
  }
}

/**
 * Загружает счётчики «Новое» и обновляет бейджи.
 * Сейчас — заглушка. В этапе 2.2 заменим на apiGet('/me/counters').
 */
export async function refreshCounters() {
  if (!isAuthenticated()) {
    applyCounters({ chat: 0, forum: 0, classifieds: 0 });
    return;
  }
  // TODO(этап 2.2):
  const data = await apiGet('/me/counters');
  applyCounters(data);
}
/**
 * Восстанавливает сессию, если есть cookie.
 */
export async function restoreSession() {
  const refreshed = await tryRefresh();
  if (refreshed && !getCurrentUser()) {
    try {
      const me = await apiGet('/auth/me');
      setCurrentUser(me);
    } catch {
      // игнорируем
    }
  }
}

/**
 * Обновляет бейджи «Новое» в дропдауне пользователя.
 * Скрывает бейдж, если значение 0 или отсутствует.
 *
 * @param {{ chat?: number, forum?: number, classifieds?: number }} counters
 */
export function applyCounters(counters = {}) {
  const map = {
    chat: 'counter-chat',
    forum: 'counter-forum',
    classifieds: 'counter-classifieds',
  };
  for (const [key, id] of Object.entries(map)) {
    const el = document.getElementById(id);
    if (!el) continue;
    const value = Number(counters[key] ?? 0);
    if (value > 0) {
      el.textContent = value > 99 ? '99+' : String(value);
      el.style.display = '';
    } else {
      el.style.display = 'none';
    }
  }
}
