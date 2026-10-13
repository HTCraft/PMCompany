import {
  apiGet,
  apiPatch,
  apiPost,
  apiDelete,
} from '../lib/api.js';
import { requireAuth } from '../lib/guard.js';
import { toast } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { formatRelative, escapeHtml} from '../lib/format.js';


const state = {
  page: 1,
  limit: 20,
  total: 0,
  pages: 0,
  unreadCount: 0,
  filter: '',   // '' | 'unread' | 'read'
  items: [],
};

(async function init() {
  try {
    await requireAuth();
    renderLayout({
      title: 'Уведомления',
      activeMenu: 'notifications',
      contentHtml: renderShell(),
    });
    bindToolbar();
    await loadNotifications();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  return `
    <div class="card">
      <div class="card-header d-flex flex-wrap gap-2 align-items-center">
        <ul class="nav nav-pills nav-sm me-auto" id="filter-tabs">
          <li class="nav-item">
            <button type="button" class="nav-link active" data-filter="">
              Все
            </button>
          </li>
          <li class="nav-item">
            <button type="button" class="nav-link" data-filter="unread">
              Непрочитанные
              <span class="badge text-bg-danger ms-1" id="unread-badge" style="display:none;">
                0
              </span>
            </button>
          </li>
          <li class="nav-item">
            <button type="button" class="nav-link" data-filter="read">
              Прочитанные
            </button>
          </li>
        </ul>

        <button type="button" id="mark-all-btn" class="btn btn-sm btn-outline-primary">
          <i class="bi bi-check2-all me-1"></i> Прочитать все
        </button>
        <button type="button" id="delete-read-btn" class="btn btn-sm btn-outline-danger">
          <i class="bi bi-trash me-1"></i> Удалить прочитанные
        </button>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>

      <div class="card-footer" id="pagination-container"></div>
    </div>
  `;
}

function bindToolbar() {
  // Фильтры
  document.querySelectorAll('#filter-tabs [data-filter]').forEach((tab) => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('#filter-tabs .nav-link').forEach((t) =>
        t.classList.remove('active'),
      );
      tab.classList.add('active');
      state.filter = tab.dataset.filter;
      state.page = 1;
      loadNotifications();
    });
  });

  // Прочитать все
  document.getElementById('mark-all-btn').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Прочитать все',
      message: 'Пометить все уведомления как прочитанные?',
      confirmText: 'Да',
      variant: 'primary',
    });
    if (!ok) return;

    try {
      await apiPost('/notifications/read-all', {});
      toast('Все уведомления прочитаны', 'success');
      await loadNotifications();
    } catch (e) {
      toast(e.message || 'Не удалось', 'error');
    }
  });

  // Удалить прочитанные
  document.getElementById('delete-read-btn').addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Удаление',
      message: 'Удалить все прочитанные уведомления? Действие необратимо.',
      confirmText: 'Удалить',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      const result = await apiDelete('/notifications/read');
      toast(`Удалено: ${result.deleted ?? 0}`, 'success');
      await loadNotifications();
    } catch (e) {
      toast(e.message || 'Не удалось удалить', 'error');
    }
  });
}

// ============================================================
// Загрузка
// ============================================================

async function loadNotifications() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit,
  });
  if (state.filter === 'unread') params.set('isRead', 'false');
  if (state.filter === 'read') params.set('isRead', 'true');

  try {
    const data = await apiGet(`/notifications?${params}`);
    state.items = data.items ?? [];
    state.total = data.total;
    state.pages = data.pages;
    state.unreadCount = data.unreadCount ?? 0;

    updateUnreadBadge();
    renderList();
    renderPagination(data);
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function updateUnreadBadge() {
  const badge = document.getElementById('unread-badge');
  if (!badge) return;

  if (state.unreadCount > 0) {
    badge.textContent = state.unreadCount > 99 ? '99+' : String(state.unreadCount);
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.items.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-bell-slash fs-1"></i>
        <p class="mt-2">Уведомлений нет</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="list-group list-group-flush">
      ${state.items.map(renderItem).join('')}
    </div>
  `;

  // Обработчики
  container.querySelectorAll('[data-notification-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="delete"]')) return;
      e.preventDefault();
      onOpen(el.dataset.notificationId);
    });
  });

  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      onDelete(btn.dataset.id);
    });
  });
}

function renderItem(n) {
  const unread = !n.isRead;
  const icon = getIconForType(n.type);
  const iconClass = unread ? 'text-primary' : 'text-muted';

  return `
    <div class="list-group-item d-flex align-items-start ${unread ? 'bg-body-secondary' : ''}"
         data-notification-id="${n.id}" style="cursor: pointer;">
      <div class="me-3 ${iconClass}" style="font-size: 1.5rem;">
        <i class="bi ${icon}"></i>
      </div>
      <div class="flex-grow-1 min-width-0">
        <div class="d-flex justify-content-between align-items-start">
          <div class="fw-medium">${escapeHtml(n.title)}</div>
          <small class="text-muted ms-3 text-nowrap">
            ${formatRelative(n.createdAt)}
          </small>
        </div>
        ${
          n.body
            ? `<div class="text-muted small mt-1">${escapeHtml(n.body)}</div>`
            : ''
        }
      </div>
      <div class="ms-2 d-flex flex-column gap-1">
        ${
          unread
            ? '<span class="badge text-bg-primary align-self-start">новое</span>'
            : ''
        }
        <button type="button" class="btn btn-link btn-sm p-0 text-muted"
                data-action="delete" data-id="${n.id}" title="Удалить">
          <i class="bi bi-x-lg"></i>
        </button>
      </div>
    </div>
  `;
}

function getIconForType(type) {
  switch (type) {
    case 'CHAT_MESSAGE':
    case 'CHAT_MENTION':
      return 'bi-chat-dots';
    case 'FORUM_REPLY':
    case 'FORUM_TOPIC_CREATED':
      return 'bi-chat-square-text';
    case 'LISTING_APPROVED':
      return 'bi-check-circle';
    case 'LISTING_REJECTED':
      return 'bi-x-circle';
    case 'LISTING_SOLD':
      return 'bi-tag';
    case 'LISTING_EXPIRED':
      return 'bi-clock-history';
    default:
      return 'bi-bell';
  }
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = `<div class="text-muted small">Всего: ${data.total}</div>`;
    return;
  }

  const prevDisabled = data.page <= 1 ? 'disabled' : '';
  const nextDisabled = data.page >= data.pages ? 'disabled' : '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center">
      <div class="text-muted small">
        Всего: ${data.total}, страница ${data.page} из ${data.pages}
      </div>
      <ul class="pagination pagination-sm mb-0">
        <li class="page-item ${prevDisabled}">
          <button class="page-link" data-page="${data.page - 1}">Назад</button>
        </li>
        <li class="page-item ${nextDisabled}">
          <button class="page-link" data-page="${data.page + 1}">Вперёд</button>
        </li>
      </ul>
    </div>
  `;

  container.querySelectorAll('[data-page]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.page = parseInt(btn.dataset.page, 10);
      loadNotifications();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

// ============================================================
// Действия
// ============================================================

async function onOpen(id) {
  const n = state.items.find((x) => x.id === id);
  if (!n) return;

  if (!n.isRead) {
    try {
      await apiPatch(`/notifications/${id}/read`, {});
      n.isRead = true;
      state.unreadCount = Math.max(0, state.unreadCount - 1);
      updateUnreadBadge();

      // Обновляем визуально без перезагрузки
      const el = document.querySelector(`[data-notification-id="${id}"]`);
      el?.classList.remove('bg-body-secondary');
      el?.querySelector('.badge.text-bg-primary')?.remove();
    } catch {
      // игнорируем
    }
  }

  if (n.link) {
    window.location.href = n.link;
  }
}

async function onDelete(id) {
  try {
    await apiDelete(`/notifications/${id}`);
    toast('Уведомление удалено', 'success');
    await loadNotifications();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}
