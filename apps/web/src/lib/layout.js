import { getCurrentUser, isAuthenticated } from './auth.js';
import { apiPost } from './api.js';
import { toast } from './ui.js';
import { Dropdown } from 'bootstrap';
import { initNotificationsWidget, renderNotificationsBell } from './notifications-widget.js';

/**
 * Рендерит общий layout AdminLTE: header + sidebar + main.
 * Вызывается на каждой защищённой странице.
 *
 * @param {Object} options
 * @param {string} options.title - заголовок страницы (в <title> и в header)
 * @param {string} options.activeMenu - ключ активного пункта меню
 * @param {string} options.contentHtml - HTML содержимого main
 */
export function renderLayout({ title, activeMenu, contentHtml }) {
  const user = getCurrentUser();

  document.title = `${title} — Проект`;

  document.body.className = 'layout-fixed sidebar-expand-lg bg-body-tertiary';
  document.body.innerHTML = `
    <div class="app-wrapper">
      ${renderHeader(title, user)}
      ${renderSidebar(activeMenu, user)}
      <main class="app-main">
        <div class="app-content-header">
          <div class="container-fluid">
            <div class="row">
              <div class="col-sm-6">
                <h3 class="mb-0">${escapeHtml(title)}</h3>
              </div>
              <div class="col-sm-6">
                <ol class="breadcrumb float-sm-end">
                  <li class="breadcrumb-item"><a href="/">Главная</a></li>
                  <li class="breadcrumb-item active">${escapeHtml(title)}</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
        <div class="app-content">
          <div class="container-fluid">
            ${contentHtml}
          </div>
        </div>
      </main>
      ${renderFooter()}
    </div>
    <div class="toast-container position-fixed top-0 end-0 p-3" id="toast-container"></div>
  `;

  bindHeaderEvents();
  initBootstrapComponents();
}

function initBootstrapComponents() {
  /* // Инициализируем dropdown'ы вручную, потому что DOM заменён после старта Bootstrap
  document.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el) => {
    // Если уже инициализирован — не дублируем
    if (Dropdown.getInstance(el)) return;
    new Dropdown(el);
  }); */
  document.querySelectorAll('[data-bs-toggle="dropdown"]').forEach((el) => {
    if (Dropdown.getInstance(el)) return;

    const dd = new Dropdown(el);

    el.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      dd.toggle();
    });
  });
}

function renderHeader(title, user) {
  const displayName =
    [user?.firstName, user?.lastName].filter(Boolean).join(' ') ||
    user?.email ||
    'Пользователь';

  const initials = getInitials(displayName);

  return `
    <nav class="app-header navbar navbar-expand bg-body">
      <div class="container-fluid">
        <ul class="navbar-nav">
          <li class="nav-item">
            <a class="nav-link" data-lte-toggle="sidebar" href="#" role="button">
              <i class="bi bi-list"></i>
            </a>
          </li>
          <li class="nav-item d-none d-md-block">
            <a href="/" class="nav-link">Главная</a>
          </li>
        </ul>
        <ul class="navbar-nav ms-auto">
          <li class="nav-item dropdown">
            ${renderNotificationsBell()}
            <a class="nav-link dropdown-toggle" href="#" role="button"
               data-bs-toggle="dropdown" aria-expanded="false">
              <span class="badge text-bg-primary rounded-circle me-1"
                    style="width: 24px; height: 24px; line-height: 24px; padding: 0; text-align: center;">
                ${escapeHtml(initials)}
              </span>
              <span class="d-none d-md-inline">${escapeHtml(displayName)}</span>
            </a>
            <ul class="dropdown-menu dropdown-menu-end">
              <li>
                <a class="dropdown-item" href="/profile.html">
                  <i class="bi bi-person me-2"></i> Профиль
                </a>
              </li>
              <li><hr class="dropdown-divider"></li>
              <li>
                <button class="dropdown-item" id="logout-btn" type="button">
                  <i class="bi bi-box-arrow-right me-2"></i> Выйти
                </button>
              </li>
            </ul>
          </li>
        </ul>
      </div>
    </nav>
  `;
}

function renderSidebar(activeMenu, user) {
  const hasPermission = (p) => user?.permissions?.includes(p) ?? false;
  const hasAnyPermission = (permissions) =>
    permissions.some((p) => user?.permissions?.includes(p) ?? false);

  const items = [
  {
    key: 'forum',
    href: '/forum.html',
    icon: 'bi-chat-square-text',
    label: 'Форум',
    show: true,
  },
  {
    key: 'classifieds',
    href: '/classifieds.html',
    icon: 'bi-megaphone',
    label: 'Объявления',
    show: true,
  },
  {
    key: 'my-listings',
    href: '/my-listings.html',
    icon: 'bi-card-list',
    label: 'Мои объявления',
    show: isAuthenticated(),
  },
  {
    key: 'chat',
    href: '/chat.html',
    icon: 'bi-chat-dots',
    label: 'Чат',
    show: hasPermission('chat.view'),
  },
    // ===== Заявки =====
  {
    key: 'tickets',
    href: '/tickets.html',
    icon: 'bi-ticket-perforated',
    label: 'Заявки',
    show: hasPermission('tickets.view.own'),
  },
  {
    key: 'tickets-support',
    href: '/tickets-support.html',
    icon: 'bi-headset',
    label: 'Панель поддержки',
    show: hasPermission('tickets.view.all'),
  },
  {
    key: 'profile',
    href: '/profile.html',
    icon: 'bi-person',
    label: 'Профиль',
    show: true,
  },
  // ===== Оргструктура =====
  {
    key: 'organizations',
    href: '/admin/organizations.html',
    icon: 'bi-diagram-3',
    label: 'Оргструктура',
    show: hasPermission('organizations.view'),
  },
  // ===== Админские =====
  {
    key: 'pages',
    href: '/admin/pages.html',
    icon: 'bi-file-earmark-text',
    label: 'Страницы',
    show: hasPermission('pages.view'),
  },
  {
    key: 'forum-categories',
    href: '/admin/forum-categories.html',
    icon: 'bi-tags',
    label: 'Категории форума',
    show: hasPermission('forum.moderate'),
  },
  {
    key: 'classifieds-moderation',
    href: '/admin/classifieds.html',
    icon: 'bi-shield-check',
    label: 'Модерация объявлений',
    show: hasPermission('classifieds.moderate'),
  },
  {
    key: 'classifieds-categories',
    href: '/admin/classifieds-categories.html',
    icon: 'bi-tags-fill',
    label: 'Категории объявлений',
    show: hasPermission('classifieds.moderate'),
  },
  {
    key: 'chat-rooms',
    href: '/admin/chat-rooms.html',
    icon: 'bi-chat-square-text',
    label: 'Комнаты чата',
    show: hasPermission('chat.room.manage'),
  },
   // ===== Дашборд — первым в админской группе =====
  {
    key: 'dashboard',
    href: '/admin/dashboard.html',
    icon: 'bi-speedometer2',
    label: 'Дашборд',
    show: hasAnyPermission([
      'users.view',
      'tickets.view.all',
      'classifieds.moderate',
      'organizations.view',
    ]),
  },
  // ===== Админка заявок =====
  {
    key: 'tickets-categories',
    href: '/admin/tickets-categories.html',
    icon: 'bi-tags',
    label: 'Категории заявок',
    show: hasPermission('tickets.categories.manage'),
  },
  {
    key: 'tickets-priorities',
    href: '/admin/tickets-priorities.html',
    icon: 'bi-flag',
    label: 'Приоритеты заявок',
    show: hasPermission('tickets.priorities.manage'),
  },
  {
    key: 'tickets-statuses',
    href: '/admin/tickets-statuses.html',
    icon: 'bi-list-check',
    label: 'Статусы заявок',
    show: hasPermission('tickets.statuses.manage'),
  },
  {
    // ===== Пользователи и RBAC =====
    key: 'users',
    href: '/admin/users.html',
    icon: 'bi-people',
    label: 'Пользователи',
    show: hasPermission('users.view'),
  },
  {
    key: 'roles',
    href: '/admin/roles.html',
    icon: 'bi-shield-lock',
    label: 'Роли и права',
    show: hasPermission('rbac.role.view'),
  },
  {
    key: 'groups',
    href: '/admin/groups.html',
    icon: 'bi-people-fill',
    label: 'Группы',
    show: hasPermission('rbac.group.view'),
  },
];

  const visibleItems = items.filter((i) => i.show);

  return `
    <aside class="app-sidebar bg-body-secondary shadow" data-bs-theme="dark">
      <div class="sidebar-brand">
        <a href="/" class="brand-link">
          <span class="brand-text fw-light">Проект</span>
        </a>
      </div>
      <div class="sidebar-wrapper">
        <nav class="mt-2">
          <ul class="nav sidebar-menu flex-column" data-lte-toggle="treeview"
              role="navigation" aria-label="Main navigation">
            ${visibleItems
              .map(
                (item) => `
              <li class="nav-item">
                <a href="${item.href}" class="nav-link ${activeMenu === item.key ? 'active' : ''}">
                  <i class="nav-icon bi ${item.icon}"></i>
                  <p>${escapeHtml(item.label)}</p>
                </a>
              </li>
            `,
              )
              .join('')}
          </ul>
        </nav>
      </div>
    </aside>
  `;
}

function renderFooter() {
  return `
    <footer class="app-footer">
      <div class="float-end d-none d-sm-inline">v0.1.0</div>
      <strong>&copy; 2026 Проект.</strong>
    </footer>
  `;
}

async function bindHeaderEvents() {
  try {
      await initNotificationsWidget();
    } catch (e) {
      console.warn('Не удалось инициализировать уведомления:', e);
    }

  const logoutBtn = document.getElementById('logout-btn');
  if (!logoutBtn) return;

  logoutBtn.addEventListener('click', async () => {
    try {
      await apiPost('/auth/logout', {});
    } catch {
      // игнорируем — cookie всё равно очистим
    }
    // Полная перезагрузка сбросит access-токен из памяти
    window.location.href = '/login.html';
  });
}

function getInitials(name) {
  const parts = String(name).trim().split(/\s+/);
  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * HTML-escape для использования в шаблонах.
 */
export { escapeHtml };
