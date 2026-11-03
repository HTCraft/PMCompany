import { getCurrentUser, isAuthenticated, getAccessToken, onAuthChange } from './auth.js';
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

  document.title = `${title} — Меридиан`;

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

  // Кнопка «Видеоконференции» — открывает video-web с #token= + #theme=
  //bindVideoLink(document);
  // Кнопки внешних приложений (передают #token= и #theme=)
  bindExternalLink(document, '[data-video-link]', 'VITE_VIDEO_WEB_URL');
  bindExternalLink(document, '[data-tasks-link]', 'VITE_TRACKER_WEB_URL');
}

export function renderSidebar(activeMenu, user) {
  const hasPermission = (p) => user?.permissions?.includes(p) ?? false;
  const hasAnyPermission = (permissions) =>
    permissions.some((p) => user?.permissions?.includes(p) ?? false);

  // Описываем дерево. Узел либо { key, href, icon, label, show } — лист,
  // либо { key, icon, label, show, children: [...] } — группа.
  const items = [
    // ===== Первый уровень: пользовательские пункты =====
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
      key: 'tasks',
      href: '#',
      icon: 'bi-kanban',
      label: 'Трекер задач',
      show:
        hasPermission('tasks.view') &&
        Boolean(import.meta.env.VITE_TRACKER_WEB_URL),
      external: true,
    },
    {
      key: 'video',
      href: '#',
      icon: 'bi-camera-video',
      label: 'Видеоконференции',
      show:
        hasPermission('video.view') &&
        Boolean(import.meta.env.VITE_VIDEO_WEB_URL),
      external: true,
    },
    {
      key: 'tickets',
      href: '/tickets.html',
      icon: 'bi-ticket-perforated',
      label: 'Заявки',
      show: hasPermission('tickets.view.own'),
    },
    {
      key: 'profile',
      href: '/profile.html',
      icon: 'bi-person',
      label: 'Профиль',
      show: isAuthenticated(),
    },

    // ===== Администрирование (раскрывающееся дерево) =====
    {
      key: 'admin',
      icon: 'bi-gear',
      label: 'Администрирование',
      children: [
        {
          key: 'dashboard',
          href: '/admin/dashboard.html',
          icon: 'bi-speedometer2',
          label: 'Дашборд',
          show: hasAnyPermission([
          'users.view',
          'rbac.role.view',
          'rbac.group.view',
          'pages.view',
          'organizations.view',
          'forum.moderate',
          'chat.room.manage',
          'classifieds.moderate',
          'tickets.view.all',
          'tickets.categories.manage',
          'tickets.priorities.manage',
          'tickets.statuses.manage',
          ]),
        },
        {
          key: 'pages',
          href: '/admin/pages.html',
          icon: 'bi-file-earmark-text',
          label: 'Страницы',
          show: hasPermission('pages.view'),
        },
        {
          key: 'organizations-group',
          icon: 'bi-diagram-3',
          label: 'Оргструктура',
          show: hasPermission('organizations.view'),
          children: [
            {
              key: 'organizations',
              href: '/admin/organizations.html',
              icon: 'bi-diagram-3',
              label: 'Структура',
              show: true,
            },
            {
              key: 'organizations-types',
              href: '/admin/organizations-types.html',
              icon: 'bi-tags',
              label: 'Типы подразделений',
              show: true,
            },
            {
              key: 'organizations-roles',
              href: '/admin/organizations-roles.html',
              icon: 'bi-person-badge',
              label: 'Роли в подразделениях',
              show: true,
            },
          ],
        },
        {
          key: 'forum-admin-group',
          icon: 'bi-chat-square-text',
          label: 'Форум',
          show: hasPermission('forum.moderate'),
          children: [
            {
              key: 'forum-categories',
              href: '/admin/forum-categories.html',
              icon: 'bi-tags',
              label: 'Категории форума',
              show: true,
            },
          ],
        },
        {
          key: 'chat-admin-group',
          icon: 'bi-chat-dots',
          label: 'Чат',
          show: hasPermission('chat.room.manage'),
          children: [
            {
              key: 'chat-rooms',
              href: '/admin/chat-rooms.html',
              icon: 'bi-chat-square-text',
              label: 'Комнаты чата',
              show: true,
            },
          ],
        },
        {
          key: 'classifieds-admin-group',
          icon: 'bi-megaphone',
          label: 'Объявления',
          show: hasPermission('classifieds.moderate'),
          children: [
            {
              key: 'classifieds-moderation',
              href: '/admin/classifieds.html',
              icon: 'bi-shield-check',
              label: 'Модерация',
              show: true,
            },
            {
              key: 'classifieds-categories',
              href: '/admin/classifieds-categories.html',
              icon: 'bi-tags-fill',
              label: 'Категории',
              show: true,
            },
          ],
        },
        {
          key: 'tickets-admin-group',
          icon: 'bi-ticket-perforated',
          label: 'Заявки',
          show: hasAnyPermission([
            'tickets.view.all',
            'tickets.categories.manage',
            'tickets.priorities.manage',
            'tickets.statuses.manage',
          ]),
          children: [
            {
              key: 'tickets-support',
              href: '/tickets-support.html',
              icon: 'bi-headset',
              label: 'Панель поддержки',
              show: hasPermission('tickets.view.all'),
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
          ],
        },
        {
          key: 'access-group',
          icon: 'bi-shield-lock',
          label: 'Доступ',
          show: hasAnyPermission([
            'users.view',
            'rbac.group.view',
            'rbac.role.view',
          ]),
          children: [
            {
              key: 'users',
              href: '/admin/users.html',
              icon: 'bi-people',
              label: 'Пользователи',
              show: hasPermission('users.view'),
            },
            {
              key: 'groups',
              href: '/admin/groups.html',
              icon: 'bi-people-fill',
              label: 'Группы',
              show: hasPermission('rbac.group.view'),
            },
            {
              key: 'roles',
              href: '/admin/roles.html',
              icon: 'bi-shield-lock',
              label: 'Роли и права',
              show: hasPermission('rbac.role.view'),
            },
          ],
        },
      ],
    },
  ];

  return `
    <aside class="app-sidebar bg-body-secondary shadow" data-bs-theme="dark">
      <div class="sidebar-brand">
        <a href="/" class="brand-link">
          <span class="brand-text fw-light">Меридиан</span>
        </a>
      </div>
      <div class="sidebar-wrapper">
        <nav class="mt-2">
          <ul class="nav sidebar-menu flex-column" data-lte-toggle="treeview"
              role="navigation" aria-label="Main navigation">
            ${renderItems(items, activeMenu)}
          </ul>
        </nav>
      </div>
    </aside>
  `;
}

// ============================================================
// Рекурсивный рендер дерева меню
// ============================================================

/**
 * Определяет, «активен» ли узел — сам или кто-то из его потомков.
 */
function isNodeActive(node, activeMenu) {
  if (node.key === activeMenu) return true;
  if (node.children) {
    return node.children.some((child) => isNodeActive(child, activeMenu));
  }
  return false;
}

/**
 * Оставляет только видимые узлы.
 * Для групп: скрывает, если сама show:false
 * или если все дети скрыты.
 */
function filterVisible(items) {
  return items
    .map((node) => {
      if (node.children) {
        if (node.show === false) return null;      // ← ГЛАВНОЕ
        const children = filterVisible(node.children);
        if (children.length === 0) return null;
        return { ...node, children };
      }
      return node.show === false ? null : node;
    })
    .filter(Boolean);
}

/**
 * Рендерит список узлов.
 */
function renderItems(items, activeMenu) {
  return filterVisible(items)
    .map((node) => renderNode(node, activeMenu))
    .join('');
}

/**
 * Рендерит один узел — лист или группу.
 */
function renderNode(node, activeMenu) {
  const isActive = isNodeActive(node, activeMenu);

  if (node.children) {
    // Группа — раскрывающаяся.
    const openClass = isActive ? 'menu-open' : '';
    const activeClass = isActive ? 'active' : '';

    return `
      <li class="nav-item ${openClass}">
        <a href="#" class="nav-link ${activeClass}">
          <i class="nav-icon bi ${node.icon}"></i>
          <p>
            ${escapeHtml(node.label)}
            <i class="nav-arrow bi bi-chevron-right"></i>
          </p>
        </a>
        <ul class="nav nav-treeview">
          ${renderItems(node.children, activeMenu)}
        </ul>
      </li>
    `;
  }

    // Лист — обычная ссылка.
  const activeClass = isActive ? 'active' : '';
  let externalAttr = '';
  if (node.external) {
    if (node.key === 'video') externalAttr = 'data-video-link';
    if (node.key === 'tasks') externalAttr = 'data-tasks-link';
  }
  return `
    <li class="nav-item">
      <a href="${node.href}" class="nav-link ${activeClass}" ${externalAttr}>
        <i class="nav-icon bi ${node.icon}"></i>
        <p>${escapeHtml(node.label)}</p>
      </a>
    </li>
  `;
}

function renderFooter() {
  return `
    <footer class="app-footer">
      <div class="float-end d-none d-sm-inline">v0.1.0</div>
      <strong>&copy; 2026 Меридиан.</strong>
    </footer>
  `;
}

/**
 * Открывает внешнее приложение (video-web / tracker) с access-токеном и темой в #hash.
 * Cookie pmc_refresh (path=/api/auth) между origin'ами не ходит,
 * поэтому токен передаём явно — это основной способ входа.
 */
function bindExternalLink(root, selector, envVar) {
  const link = root.querySelector(selector);
  if (!link) return;

  const apply = () => {
  const token = getAccessToken();
  const base = import.meta.env[envVar];
  console.log('[bindExternalLink]', envVar, { token: !!token, base });
  if (!token || !base) {
    link.setAttribute('href', '#');
    return;
  }

  const theme = localStorage.getItem('pmc-theme') || 'light';
  link.setAttribute(
    'href',
    `${base}/#token=${encodeURIComponent(token)}&theme=${theme}`,
  );
  link.setAttribute('target', '_blank');
  link.setAttribute('rel', 'noopener');
};

  apply();
  onAuthChange(apply);

  link.addEventListener('click', (e) => {
    if (!getAccessToken()) {
      e.preventDefault();
      window.location.href = '/login.html';
    }
  });
}
