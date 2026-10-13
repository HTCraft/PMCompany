import { apiGet, apiPost, apiPatch, apiDelete } from './api.js';
import { isAuthenticated } from './auth.js';
import {
  connectNotificationsSocket,
  onNotification,
} from './notifications-socket.js';
import { escapeHtml, formatRelative } from './format.js';
import { toast } from './ui.js';
import { refreshCounters } from './counters.js';

const state = {
  unreadCount: 0,
  items: [],
  dropdownOpen: false,
};

/**
 * Рендерит колокольчик и подключает real-time обновления.
 * Возвращает HTML-строку для вставки в header.
 */
export function renderNotificationsBell() {
  if (!isAuthenticated()) return '';

  return `
    <li class="nav-item dropdown" id="notifications-bell">
      <a class="nav-link position-relative" href="#" role="button"
         data-bs-toggle="dropdown" data-bs-strategy="fixed"
         data-bs-auto-close="outside" aria-expanded="false">
        <i class="bi bi-bell"></i>
        <span class="badge rounded-pill text-bg-danger position-absolute"
              id="notifications-badge"
              style="display: none; top: 0; right: 0; font-size: 10px; padding: 2px 5px;">
          0
        </span>
      </a>
      <div class="dropdown-menu dropdown-menu-end p-0"
           style="min-width: 360px; max-width: 420px;">
        <div class="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
          <strong>Уведомления</strong>
          <button type="button" class="btn btn-link btn-sm p-0 text-decoration-none"
                  id="mark-all-read-btn">
            Прочитать все
          </button>
        </div>
        <div id="notifications-list" style="max-height: 400px; overflow-y: auto;">
          <div class="text-center text-muted py-4 small">
            <div class="spinner-border spinner-border-sm" role="status"></div>
          </div>
        </div>
        <div class="border-top px-3 py-2 text-center">
          <a href="/notifications.html" class="small text-decoration-none">
            Показать все
          </a>
        </div>
      </div>
    </li>
  `;
}

/**
 * Инициализирует виджет — вызывает после вставки HTML в DOM.
 * Подключается к WebSocket, загружает список, вешает обработчики.
 */
export async function initNotificationsWidget() {
  if (!isAuthenticated()) return;

  const bell = document.getElementById('notifications-bell');
  if (!bell) return;

  // Загружаем начальное состояние
  await refreshUnreadCount();
  await loadRecentNotifications();

  // Обработчик «Прочитать все»
  const markAllBtn = document.getElementById('mark-all-read-btn');
  markAllBtn?.addEventListener('click', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    try {
      await apiPost('/notifications/read-all', {});
      await refreshUnreadCount();
      await loadRecentNotifications();
      toast('Все уведомления прочитаны', 'success');
    } catch (err) {
      toast(err.message || 'Не удалось', 'error');
    }
  });

  // Обработчик открытия dropdown — обновляем список
  bell.addEventListener('show.bs.dropdown', () => {
    loadRecentNotifications();
  });

  // Подключаем WebSocket
  try {
    connectNotificationsSocket();
    onNotification('notification:new', (notification) => {
      state.unreadCount += 1;
      refreshCounters().catch(() => {});
      updateBadge();
      // Перезагружаем список, если dropdown открыт
      const menu = bell.querySelector('.dropdown-menu');
      if (menu?.classList.contains('show')) {
        loadRecentNotifications();
      }
      // Показываем toast
      toast(notification.title, 'info');
    });
  } catch (e) {
    console.warn('Не удалось подключиться к /notifications:', e);
  }
}

async function refreshUnreadCount() {
  try {
    const data = await apiGet('/notifications/unread-count');
    state.unreadCount = data.count ?? 0;
    updateBadge();
  } catch {
    state.unreadCount = 0;
  }
}

function updateBadge() {
  const badge = document.getElementById('notifications-badge');
  if (!badge) return;

  if (state.unreadCount > 0) {
    badge.textContent = state.unreadCount > 99 ? '99+' : String(state.unreadCount);
    badge.style.display = 'inline-block';
  } else {
    badge.style.display = 'none';
  }
}

async function loadRecentNotifications() {
  const container = document.getElementById('notifications-list');
  if (!container) return;

  try {
    const data = await apiGet('/notifications?limit=10');
    state.items = data.items ?? [];
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="text-muted small text-center py-3">
        Не удалось загрузить
      </div>
    `;
  }
}

function renderList() {
  const container = document.getElementById('notifications-list');
  if (!container) return;

  if (!state.items.length) {
    container.innerHTML = `
      <div class="text-muted small text-center py-4">
        <i class="bi bi-bell-slash fs-4 d-block mb-2"></i>
        Уведомлений пока нет
      </div>
    `;
    return;
  }

  container.innerHTML = state.items.map(renderItem).join('');

  // Обработчики: клик по уведомлению, удаление
  container.querySelectorAll('[data-notification-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      if (e.target.closest('[data-action="delete"]')) return;
      onNotificationClick(el.dataset.notificationId);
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

  return `
    <div class="d-flex align-items-start px-3 py-2 border-bottom ${unread ? 'bg-body-secondary' : ''}"
         data-notification-id="${n.id}" style="cursor: pointer;">
      <div class="me-2 text-primary" style="font-size: 1.2rem;">
        <i class="bi ${icon}"></i>
      </div>
      <div class="flex-grow-1 min-width-0">
        <div class="small fw-medium">${escapeHtml(n.title)}</div>
        ${
          n.body
            ? `<div class="text-muted small text-truncate" style="max-width: 280px;">${escapeHtml(n.body)}</div>`
            : ''
        }
        <div class="text-muted" style="font-size: 11px;">
          ${formatRelative(n.createdAt)}
        </div>
      </div>
      <button type="button" class="btn btn-link btn-sm p-0 text-muted ms-2"
              data-action="delete" data-id="${n.id}" title="Удалить">
        <i class="bi bi-x"></i>
      </button>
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

async function onNotificationClick(id) {
  const n = state.items.find((x) => x.id === id);
  if (!n) return;

  if (!n.isRead) {
    try {
      await apiPatch(`/notifications/${id}/read`, {});
      n.isRead = true;
      state.unreadCount = Math.max(0, state.unreadCount - 1);
      updateBadge();
      // Перерисовываем, убирая подсветку
      const el = document.querySelector(`[data-notification-id="${id}"]`);
      el?.classList.remove('bg-body-secondary');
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
    state.items = state.items.filter((x) => x.id !== id);
    const n = state.items.find((x) => x.id === id);
    if (n && !n.isRead) {
      state.unreadCount = Math.max(0, state.unreadCount - 1);
      updateBadge();
    }
    renderList();
    await refreshUnreadCount();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}
