import { getCurrentUser, isAuthenticated } from './auth.js';
import { buildHeaderHtml, bindHeaderEvents } from './header.js';
import { escapeHtml } from './format.js';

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
      ${buildHeaderHtml({
        withSidebarToggle: true,
        withAppHeader: true,
      })}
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

  // bindHeaderEvents из header.js: тема, дропдаун юзера, logout, уведомления.
  // Он async — вызываем без await, ошибки логируем.
  bindHeaderEvents(document).catch((e) =>
    console.warn('bindHeaderEvents:', e),
  );
}

export function renderSidebar(activeMenu, user) {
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
      show: isAuthenticated(),
    },
    {
      key: 'organizations',
      href: '/admin/organizations.html',
      icon: 'bi-diagram-3',
      label: 'Оргструктура',
      show: hasPermission('organizations.view'),
    },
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
