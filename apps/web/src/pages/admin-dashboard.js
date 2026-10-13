import { apiGet } from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { renderLayout } from '../lib/layout.js';
import {
  formatDateTime,
  formatRelative,
  formatUserName,
} from '../lib/format.js';
import { renderAvatar } from '../lib/avatar.js';
import { escapeHtml } from '../lib/format.js';

// Chart.js
import {
  Chart,
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
} from 'chart.js';

Chart.register(
  LineController,
  LineElement,
  PointElement,
  LinearScale,
  CategoryScale,
  Tooltip,
  Legend,
  Filler,
);

const state = {
  user: null,
  permissions: [],
  data: null,
  days: 30,
  charts: {},
};

(async function init() {
  try {
    state.user = await requirePermission('users.view');
    state.permissions = state.user.permissions ?? [];

    renderLayout({
      title: 'Дашборд',
      activeMenu: 'dashboard',
      contentHtml: renderShell(),
    });

    bindToolbar();
    await loadStats();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  return `
    <nav aria-label="breadcrumb">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/">Главная</a></li>
        <li class="breadcrumb-item active">Дашборд</li>
      </ol>
    </nav>

    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">
        <i class="bi bi-speedometer2 me-2"></i> Дашборд
      </h1>
      <div class="d-flex gap-2 align-items-center">
        <label for="days-select" class="text-muted small mb-0">Период:</label>
        <select id="days-select" class="form-select form-select-sm" style="width: auto;">
          <option value="7">7 дней</option>
          <option value="30" selected>30 дней</option>
          <option value="90">90 дней</option>
        </select>
      </div>
    </div>

    <div id="dashboard-container">
      <div class="text-center text-muted py-5">
        <div class="spinner-border" role="status"></div>
        <p class="mt-2 mb-0">Загрузка статистики...</p>
      </div>
    </div>
  `;
}

function bindToolbar() {
  const select = document.getElementById('days-select');
  select.addEventListener('change', () => {
    state.days = parseInt(select.value, 10);
    loadStats();
  });
}

// ============================================================
// Загрузка данных
// ============================================================

async function loadStats() {
  const container = document.getElementById('dashboard-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.data = await apiGet(`/dashboard/stats?days=${state.days}`);
    renderDashboard();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

// ============================================================
// Рендер
// ============================================================

function renderDashboard() {
  const container = document.getElementById('dashboard-container');
  const d = state.data;

  container.innerHTML = `
    ${renderCounters(d.counters)}
    ${renderCharts()}
    ${renderQuickLinks()}
    ${renderRecentEvents(d.recent)}
  `;

  // Уничтожаем старые графики (при смене периода)
  for (const key of Object.keys(state.charts)) {
    state.charts[key]?.destroy();
  }
  state.charts = {};

  // Создаём графики после вставки canvas в DOM
  requestAnimationFrame(() => {
    renderChartsData(d.charts);
  });
}

// ============================================================
// Счётчики
// ============================================================

function renderCounters(c) {
  const canSee = {
    users: hasAny(['users.view', 'organizations.view', 'tickets.view.all']),
    tickets: hasAny(['tickets.view.all', 'tickets.view.own']),
    listings: hasAny(['classifieds.view', 'classifieds.moderate']),
    forum: hasAny(['forum.view', 'forum.moderate']),
    chat: hasAny(['chat.view', 'chat.room.manage']),
    organizations: hasAny(['organizations.view', 'organizations.member.manage']),
  };

  return `
    <div class="row g-3 mb-4">
      ${canSee.users ? renderCounterCard({
        icon: 'bi-people',
        color: 'primary',
        title: 'Пользователи',
        main: c.users.total,
        lines: [
          { label: 'Активные', value: c.users.active },
          { label: 'Заблокированные', value: c.users.blocked },
        ],
      }) : ''}

      ${canSee.tickets ? renderCounterCard({
        icon: 'bi-ticket-perforated',
        color: 'warning',
        title: 'Заявки',
        main: c.tickets.open,
        lines: [
          { label: 'Открытые', value: c.tickets.open },
          { label: 'Просроченные', value: c.tickets.overdue, danger: c.tickets.overdue > 0 },
          { label: 'Закрыто за 30 дней', value: c.tickets.closedLast30 },
        ],
      }) : ''}

      ${canSee.listings ? renderCounterCard({
        icon: 'bi-megaphone',
        color: 'info',
        title: 'Объявления',
        main: c.listings.published,
        lines: [
          { label: 'Опубликовано', value: c.listings.published },
          { label: 'На модерации', value: c.listings.pending, danger: c.listings.pending > 0 },
          { label: 'Черновики', value: c.listings.draft },
        ],
      }) : ''}

      ${canSee.forum ? renderCounterCard({
        icon: 'bi-chat-square-text',
        color: 'success',
        title: 'Форум',
        main: c.forum.topics,
        lines: [
          { label: 'Тем', value: c.forum.topics },
          { label: 'Постов', value: c.forum.posts },
        ],
      }) : ''}

      ${canSee.chat ? renderCounterCard({
        icon: 'bi-chat-dots',
        color: 'secondary',
        title: 'Чат',
        main: c.chat.messagesLast24h,
        lines: [
          { label: 'За 24 часа', value: c.chat.messagesLast24h },
        ],
      }) : ''}

      ${canSee.organizations ? renderCounterCard({
        icon: 'bi-diagram-3',
        color: 'dark',
        title: 'Оргструктура',
        main: c.organizations.companies,
        lines: [
          { label: 'Компаний', value: c.organizations.companies },
          { label: 'Подразделений', value: c.organizations.units },
          { label: 'Сотрудников', value: c.organizations.employees },
        ],
      }) : ''}
    </div>
  `;
}

function renderCounterCard({ icon, color, title, main, lines }) {
  return `
    <div class="col-md-6 col-lg-4 col-xl-2">
      <div class="card h-100 border-${color} border-opacity-25">
        <div class="card-body">
          <div class="d-flex justify-content-between align-items-start mb-2">
            <div class="text-${color}">
              <i class="bi ${icon} fs-3"></i>
            </div>
          </div>
          <div class="h3 mb-1">${main}</div>
          <div class="text-muted small mb-2">${escapeHtml(title)}</div>
          ${lines
            .map(
              (l) => `
            <div class="d-flex justify-content-between small ${l.danger ? 'text-danger' : 'text-muted'}">
              <span>${escapeHtml(l.label)}</span>
              <span class="fw-medium">${l.value}</span>
            </div>
          `,
            )
            .join('')}
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Графики
// ============================================================

function renderCharts() {
  return `
    <div class="row g-3 mb-4">
      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-person-plus me-2"></i> Регистрации
            </h6>
          </div>
          <div class="card-body">
            <canvas id="chart-registrations" style="max-height: 250px;"></canvas>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-ticket-perforated me-2"></i> Новые заявки
            </h6>
          </div>
          <div class="card-body">
            <canvas id="chart-tickets" style="max-height: 250px;"></canvas>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-megaphone me-2"></i> Новые объявления
            </h6>
          </div>
          <div class="card-body">
            <canvas id="chart-listings" style="max-height: 250px;"></canvas>
          </div>
        </div>
      </div>

      <div class="col-lg-6">
        <div class="card h-100">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-chat-dots me-2"></i> Сообщения в чате
            </h6>
          </div>
          <div class="card-body">
            <canvas id="chart-chat" style="max-height: 250px;"></canvas>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderChartsData(charts) {
  createLineChart(
    'chart-registrations',
    charts.registrations,
    'Регистрации',
    'rgb(13, 110, 253)',
  );
  createLineChart(
    'chart-tickets',
    charts.tickets,
    'Заявки',
    'rgb(255, 193, 7)',
  );
  createLineChart(
    'chart-listings',
    charts.listings,
    'Объявления',
    'rgb(13, 202, 240)',
  );
  createLineChart(
    'chart-chat',
    charts.chat,
    'Сообщения',
    'rgb(108, 117, 125)',
  );
}

function createLineChart(canvasId, series, label, color) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;

  const labels = series.map((p) => formatShortDate(p.date));
  const data = series.map((p) => p.count);

  state.charts[canvasId] = new Chart(canvas, {
    type: 'line',
    data: {
      labels,
      datasets: [
        {
          label,
          data,
          borderColor: color,
          backgroundColor: color.replace('rgb', 'rgba').replace(')', ', 0.1)'),
          fill: true,
          tension: 0.3,
          pointRadius: 2,
          pointHoverRadius: 5,
        },
      ],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: {
          mode: 'index',
          intersect: false,
        },
      },
      scales: {
        x: {
          grid: { display: false },
          ticks: { maxTicksLimit: 10, font: { size: 10 } },
        },
        y: {
          beginAtZero: true,
          ticks: { precision: 0, font: { size: 10 } },
        },
      },
    },
  });
}

function formatShortDate(dateStr) {
  // 2026-10-07 → 07.10
  const [y, m, d] = dateStr.split('-');
  return `${d}.${m}`;
}

// ============================================================
// Быстрые ссылки
// ============================================================

function renderQuickLinks() {
  const links = [
    {
      href: '/admin/users.html',
      icon: 'bi-people',
      label: 'Пользователи',
      color: 'primary',
      show: hasPermission('users.view'),
    },
    {
      href: '/tickets-support.html',
      icon: 'bi-headset',
      label: 'Заявки',
      color: 'warning',
      show: hasPermission('tickets.view.all'),
    },
    {
      href: '/admin/classifieds.html',
      icon: 'bi-megaphone',
      label: 'Объявления',
      color: 'info',
      show: hasPermission('classifieds.moderate'),
    },
    {
      href: '/admin/forum-categories.html',
      icon: 'bi-tags',
      label: 'Категории форума',
      color: 'success',
      show: hasPermission('forum.moderate'),
    },
    {
      href: '/admin/organizations.html',
      icon: 'bi-diagram-3',
      label: 'Оргструктура',
      color: 'dark',
      show: hasPermission('organizations.view'),
    },
    {
      href: '/admin/chat-rooms.html',
      icon: 'bi-chat-square-text',
      label: 'Комнаты чата',
      color: 'secondary',
      show: hasPermission('chat.room.manage'),
    },
  ].filter((l) => l.show);

  if (!links.length) return '';

  return `
    <div class="mb-4">
      <h6 class="text-muted small text-uppercase mb-2">Быстрые ссылки</h6>
      <div class="row g-2">
        ${links
          .map(
            (l) => `
          <div class="col-md-4 col-lg-2">
            <a href="${l.href}"
               class="card text-decoration-none text-body h-100 border-${l.color} border-opacity-25">
              <div class="card-body text-center py-3">
                <i class="bi ${l.icon} text-${l.color} fs-3 d-block mb-1"></i>
                <div class="small">${escapeHtml(l.label)}</div>
              </div>
            </a>
          </div>
        `,
          )
          .join('')}
      </div>
    </div>
  `;
}

// ============================================================
// Последние события
// ============================================================

function renderRecentEvents(recent) {
  const canSeeUsers = hasPermission('users.view');
  const canSeeTickets = hasPermission('tickets.view.all');
  const canSeeListings = hasAny(['classifieds.view', 'classifieds.moderate']);

  const blocks = [];

  if (canSeeUsers) {
    blocks.push(renderRecentBlock({
      title: 'Последние регистрации',
      icon: 'bi-person-plus',
      viewAllHref: '/admin/users.html',
      items: recent.users.map((u) => ({
        avatar: renderAvatar(u, { size: 32, imageSize: 'small' }),
        title: formatUserName(u) || u.email,
        subtitle: u.email,
        right: formatRelative(u.createdAt),
        badge: u.isActive ? null : { text: 'заблокирован', cls: 'text-bg-secondary' },
        href: `/admin/users.html`,
      })),
    }));
  }

  if (canSeeTickets) {
    blocks.push(renderRecentBlock({
      title: 'Последние заявки',
      icon: 'bi-ticket-perforated',
      viewAllHref: '/tickets-support.html',
      items: recent.tickets.map((t) => ({
        avatar: `
          <div class="badge text-bg-light rounded-circle d-flex align-items-center justify-content-center"
               style="width: 32px; height: 32px; font-size: 11px;">
            #${t.number}
          </div>
        `,
        title: t.title,
        subtitle: formatUserName(t.author) || t.author.email,
        right: formatRelative(t.createdAt),
        badge: {
          text: t.status.displayName,
          cls: getTicketStatusBadge(t.status.name),
        },
        href: `/tickets-view.html?id=${t.id}`,
      })),
    }));
  }

  if (canSeeListings) {
    blocks.push(renderRecentBlock({
      title: 'Последние объявления',
      icon: 'bi-megaphone',
      viewAllHref: '/admin/classifieds.html',
      items: recent.listings.map((l) => ({
        avatar: `
          <div class="badge text-bg-light rounded-circle d-flex align-items-center justify-content-center"
               style="width: 32px; height: 32px;">
            <i class="bi bi-megaphone"></i>
          </div>
        `,
        title: l.title,
        subtitle: `${l.category.title} · ${formatUserName(l.author) || l.author.email}`,
        right: formatRelative(l.createdAt),
        badge: {
          text: getListingStatusLabel(l.status),
          cls: getListingStatusBadge(l.status),
        },
        href: `/admin/classifieds.html`,
      })),
    }));
  }

  if (!blocks.length) return '';

  return `
    <div class="row g-3">
      ${blocks.map((b) => `<div class="col-lg-6 col-xl-4">${b}</div>`).join('')}
    </div>
  `;
}

function renderRecentBlock({ title, icon, viewAllHref, items }) {
  return `
    <div class="card h-100">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h6 class="mb-0">
          <i class="bi ${icon} me-2"></i> ${escapeHtml(title)}
        </h6>
        <a href="${viewAllHref}" class="small text-decoration-none">Все →</a>
      </div>
      <div class="card-body p-0">
        ${
          items.length === 0
            ? '<div class="text-muted small text-center py-4">Нет записей</div>'
            : items
                .map(
                  (item) => `
          <a href="${item.href}" class="d-flex align-items-start px-3 py-2 border-bottom text-decoration-none text-body">
            <div class="me-2">${item.avatar}</div>
            <div class="flex-grow-1 min-width-0">
              <div class="small fw-medium text-truncate">${escapeHtml(item.title)}</div>
              <div class="text-muted text-truncate" style="font-size: 11px;">
                ${escapeHtml(item.subtitle)}
              </div>
            </div>
            <div class="text-end ms-2">
              ${
                item.badge
                  ? `<div class="badge ${item.badge.cls}" style="font-size: 9px;">${escapeHtml(item.badge.text)}</div>`
                  : ''
              }
              <div class="text-muted" style="font-size: 10px;">
                ${escapeHtml(item.right)}
              </div>
            </div>
          </a>
        `,
                )
                .join('')
        }
      </div>
    </div>
  `;
}

// ============================================================
// Вспомогательные
// ============================================================

function hasPermission(permission) {
  return state.permissions.includes(permission);
}

function hasAny(permissions) {
  return permissions.some((p) => state.permissions.includes(p));
}

function getTicketStatusBadge(name) {
  const map = {
    new: 'text-bg-primary',
    in_progress: 'text-bg-warning',
    waiting: 'text-bg-info',
    resolved: 'text-bg-success',
    closed: 'text-bg-secondary',
    rejected: 'text-bg-dark',
  };
  return map[name] ?? 'text-bg-secondary';
}

function getListingStatusLabel(status) {
  const map = {
    DRAFT: 'Черновик',
    PENDING: 'На модерации',
    PUBLISHED: 'Опубликовано',
    REJECTED: 'Отклонено',
    SOLD: 'Продано',
    ARCHIVED: 'Архив',
  };
  return map[status] ?? status;
}

function getListingStatusBadge(status) {
  const map = {
    DRAFT: 'text-bg-secondary',
    PENDING: 'text-bg-warning',
    PUBLISHED: 'text-bg-success',
    REJECTED: 'text-bg-danger',
    SOLD: 'text-bg-info',
    ARCHIVED: 'text-bg-dark',
  };
  return map[status] ?? 'text-bg-light';
}
