import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import { formatDateTime, formatRelative, formatUserName, escapeHtml } from '../lib/format.js';
import { renderAvatar } from '../lib/avatar.js';
import { renderMarkdown } from '../lib/markdown.js';

const state = {
  ticketId: null,
  ticket: null,
  user: null,
  permissions: [],

  // Справочники
  statuses: [],
  priorities: [],
  categories: [],
  supportUsers: [], // список пользователей с ролью support

  // Модалки
  assignModal: null,
  statusModal: null,
  priorityModal: null,
};

(async function init() {
  const params = new URLSearchParams(window.location.search);
  state.ticketId = params.get('id');

  if (!state.ticketId) {
    showFatal('Не указан ID заявки');
    return;
  }

  try {
    state.user = await requirePermission('tickets.view.own');
    state.permissions = state.user.permissions ?? [];

    renderLayout({
      title: 'Заявка',
      activeMenu: 'tickets',
      contentHtml: renderShell(),
    });

    initModals();
    bindEvents();

    await Promise.all([loadDictionaries(), loadTicket()]);
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка страницы
// ============================================================

function renderShell() {
  return `
    <nav aria-label="breadcrumb">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/tickets.html">Мои заявки</a></li>
        <li class="breadcrumb-item active" id="breadcrumb-current">Заявка</li>
      </ol>
    </nav>

    <div id="ticket-container">
      <div class="text-center text-muted py-5">
        <div class="spinner-border" role="status"></div>
      </div>
    </div>

    ${renderAssignModal()}
    ${renderStatusModal()}
    ${renderPriorityModal()}
  `;
}

// ============================================================
// Рендер карточки заявки
// ============================================================

function renderTicket() {
  const t = state.ticket;
  const container = document.getElementById('ticket-container');

  const breadcrumb = document.getElementById('breadcrumb-current');
  if (breadcrumb) breadcrumb.textContent = `#${t.number}`;

  const isAuthor = t.authorId === state.user.id;
  const isAssignee = t.assigneeId === state.user.id;
  const canViewAll = state.permissions.includes('tickets.view.all');
  const canAssign = state.permissions.includes('tickets.assign');
  const canChangeStatus = state.permissions.includes('tickets.update.status');
  const canCommentInternal = state.permissions.includes('tickets.comment.internal');
  const isFinal = t.status.isFinal;

  const overdue = t.isResolutionOverdue || t.isResponseOverdue;

  container.innerHTML = `
    <div class="row g-3">
      <!-- Левая колонка: заявка и комментарии -->
      <div class="col-lg-8">
        <!-- Шапка заявки -->
        <div class="card mb-3">
          <div class="card-body">
            <div class="d-flex justify-content-between align-items-start mb-2">
              <div>
                <h1 class="h4 mb-1">
                  <span class="text-muted">#${t.number}</span>
                  ${escapeHtml(t.title)}
                </h1>
                <div class="text-muted small">
                  Создана ${formatDateTime(t.createdAt)} ·
                  Автор: ${escapeHtml(formatUserName(t.author) || t.author.email)}
                </div>
              </div>
              <div class="text-end">
                ${renderStatusBadge(t.status)}
                ${overdue ? '<div class="badge text-bg-danger mt-1">SLA просрочен</div>' : ''}
              </div>
            </div>

            <hr>

            <div class="markdown-content" style="white-space: pre-wrap;">${renderMarkdown(t.description)}</div>
          </div>
        </div>

        <!-- Комментарии -->
        <div class="card mb-3">
          <div class="card-header d-flex justify-content-between align-items-center">
            <h6 class="mb-0">
              <i class="bi bi-chat-dots me-2"></i>
              Комментарии
              <span class="badge text-bg-secondary ms-1">${t.comments.length}</span>
            </h6>
          </div>
          <div class="card-body p-0" id="comments-container">
            ${renderComments(t.comments)}
          </div>
        </div>

        <!-- Форма комментария -->
        ${
          !isFinal || canChangeStatus
            ? `
          <div class="card">
            <div class="card-header">
              <h6 class="mb-0">Добавить комментарий</h6>
            </div>
            <form id="comment-form">
              <div class="card-body">
                <textarea id="comment-content" class="form-control font-monospace"
                          rows="4" placeholder="Ваш комментарий. Поддерживается Markdown."
                          required></textarea>
                ${
                  canCommentInternal
                    ? `
                  <div class="form-check mt-2">
                    <input type="checkbox" class="form-check-input" id="comment-internal" />
                    <label class="form-check-label small text-muted" for="comment-internal">
                      Внутренний комментарий (виден только службе поддержки)
                    </label>
                  </div>
                `
                    : ''
                }
                <div id="comment-error" class="alert alert-danger d-none mt-2 mb-0"></div>
              </div>
              <div class="card-footer text-end">
                <button type="submit" id="comment-submit" class="btn btn-primary">
                  <i class="bi bi-send me-1"></i> Отправить
                </button>
              </div>
            </form>
          </div>
        `
            : `
          <div class="alert alert-info">
            <i class="bi bi-info-circle me-2"></i>
            Заявка закрыта. Комментарии недоступны.
          </div>
        `
        }
      </div>

      <!-- Правая колонка: атрибуты и действия -->
      <div class="col-lg-4">
        <div class="card mb-3">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-info-circle me-2"></i> Свойства
            </h6>
          </div>
          <div class="card-body">
            <dl class="row mb-0 small">
              <dt class="col-5 text-muted">Категория</dt>
              <dd class="col-7">${escapeHtml(t.category.displayName)}</dd>

              <dt class="col-5 text-muted">Приоритет</dt>
              <dd class="col-7">
                <span class="badge" style="background-color: ${escapeHtml(t.priority.color)};">
                  ${escapeHtml(t.priority.displayName)}
                </span>
              </dd>

              <dt class="col-5 text-muted">Статус</dt>
              <dd class="col-7">${renderStatusBadge(t.status)}</dd>

              <dt class="col-5 text-muted">Исполнитель</dt>
              <dd class="col-7" id="assignee-cell">${renderAssignee(t.assignee)}</dd>

              <dt class="col-5 text-muted">Обновлено</dt>
              <dd class="col-7">${formatRelative(t.updatedAt)}</dd>

              ${
                t.firstResponseAt
                  ? `
                <dt class="col-5 text-muted">Первая реакция</dt>
                <dd class="col-7">${formatDateTime(t.firstResponseAt)}</dd>
              `
                  : ''
              }

              ${
                t.closedAt
                  ? `
                <dt class="col-5 text-muted">Закрыта</dt>
                <dd class="col-7">${formatDateTime(t.closedAt)}</dd>
              `
                  : ''
              }
            </dl>
          </div>
        </div>

        <!-- SLA -->
        <div class="card mb-3">
          <div class="card-header">
            <h6 class="mb-0">
              <i class="bi bi-hourglass-split me-2"></i> SLA
            </h6>
          </div>
          <div class="card-body small">
            <div class="mb-2">
              <div class="d-flex justify-content-between">
                <span class="text-muted">Реакция до:</span>
                <span class="${t.isResponseOverdue ? 'text-danger fw-bold' : ''}">
                  ${t.responseDueAt ? formatDateTime(t.responseDueAt) : '—'}
                </span>
              </div>
              ${
                t.firstResponseAt
                  ? '<div class="text-success small">✓ Реакция выполнена</div>'
                  : t.isResponseOverdue
                    ? '<div class="text-danger small">✗ Просрочено</div>'
                    : ''
              }
            </div>

            <div>
              <div class="d-flex justify-content-between">
                <span class="text-muted">Решение до:</span>
                <span class="${t.isResolutionOverdue ? 'text-danger fw-bold' : ''}">
                  ${t.resolutionDueAt ? formatDateTime(t.resolutionDueAt) : '—'}
                </span>
              </div>
              ${
                t.closedAt
                  ? '<div class="text-success small">✓ Решено</div>'
                  : t.isResolutionOverdue
                    ? '<div class="text-danger small">✗ Просрочено</div>'
                    : ''
              }
            </div>
          </div>
        </div>

        <!-- Действия SUPPORT -->
        ${
          canAssign || canChangeStatus
            ? `
          <div class="card">
            <div class="card-header">
              <h6 class="mb-0">
                <i class="bi bi-gear me-2"></i> Действия
              </h6>
            </div>
            <div class="card-body d-grid gap-2">
              ${
                canAssign && !isFinal
                  ? `
                <button type="button" id="action-assign-btn"
                        class="btn btn-outline-primary btn-sm">
                  <i class="bi bi-person-check me-1"></i>
                  ${t.assignee ? 'Изменить исполнителя' : 'Назначить'}
                </button>
              `
                  : ''
              }
              ${
                canChangeStatus && !isFinal
                  ? `
                <button type="button" id="action-status-btn"
                        class="btn btn-outline-primary btn-sm">
                  <i class="bi bi-arrow-repeat me-1"></i> Сменить статус
                </button>
              `
                  : ''
              }
              ${
                canAssign && !isFinal
                  ? `
                <button type="button" id="action-priority-btn"
                        class="btn btn-outline-primary btn-sm">
                  <i class="bi bi-flag me-1"></i> Сменить приоритет
                </button>
              `
                  : ''
              }
            </div>
          </div>
        `
            : ''
        }
      </div>
    </div>
  `;

  bindTicketEvents();
}

function renderStatusBadge(status) {
  const map = {
    new: 'text-bg-primary',
    in_progress: 'text-bg-warning',
    waiting: 'text-bg-info',
    resolved: 'text-bg-success',
    closed: 'text-bg-secondary',
    rejected: 'text-bg-dark',
  };
  const cls = map[status.name] ?? 'text-bg-secondary';
  return `<span class="badge ${cls}">${escapeHtml(status.displayName)}</span>`;
}

function renderAssignee(assignee) {
  if (!assignee) {
    return '<span class="text-muted">не назначен</span>';
  }
  const name = formatUserName(assignee) || assignee.email;
  return `
    <div class="d-flex align-items-center gap-2">
      ${renderAvatar(assignee, { size: 24, imageSize: 'small' })}
      <span>${escapeHtml(name)}</span>
    </div>
  `;
}

// ============================================================
// Комментарии
// ============================================================

function renderComments(comments) {
  if (!comments.length) {
    return `
      <div class="text-center text-muted py-4 small">
        Комментариев пока нет
      </div>
    `;
  }

  return comments.map(renderComment).join('');
}

function renderComment(c) {
  const isOwn = c.authorId === state.user.id;
  const canDelete =
    isOwn || state.permissions.includes('tickets.comment.internal');

  const name = formatUserName(c.author) || c.author.email;

  return `
    <div class="border-bottom p-3 ${c.isInternal ? 'bg-warning-subtle' : ''}"
         data-comment-id="${c.id}">
      <div class="d-flex justify-content-between align-items-start mb-2">
        <div class="d-flex align-items-center gap-2">
          ${renderAvatar(c.author, { size: 32, imageSize: 'small' })}
          <div>
            <div class="fw-medium small">
              ${escapeHtml(name)}
              ${c.isInternal ? '<span class="badge text-bg-warning ms-1" style="font-size:9px;">внутренний</span>' : ''}
            </div>
            <div class="text-muted" style="font-size: 11px;">
              ${formatDateTime(c.createdAt)}
            </div>
          </div>
        </div>
        ${
          canDelete
            ? `
          <button type="button" class="btn btn-link btn-sm p-0 text-muted"
                  data-delete-comment="${c.id}" title="Удалить">
            <i class="bi bi-x-lg"></i>
          </button>
        `
            : ''
        }
      </div>
      <div class="markdown-content" style="white-space: pre-wrap;">${renderMarkdown(c.content)}</div>
    </div>
  `;
}

// ============================================================
// Загрузка данных
// ============================================================

async function loadTicket() {
  const container = document.getElementById('ticket-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.ticket = await apiGet(`/tickets/${state.ticketId}`);
    renderTicket();
  } catch (e) {
    showFatal(e.message || 'Не удалось загрузить заявку');
  }
}

async function loadDictionaries() {
  try {
    const data = await apiGet('/tickets/dictionaries');
    state.statuses = data.statuses ?? [];
    state.priorities = data.priorities ?? [];
    state.categories = data.categories ?? [];
  } catch (e) {
    console.warn('Не удалось загрузить справочники:', e);
  }
}

async function loadSupportUsers() {
  // Загружаем пользователей с правом tickets.view.all (SUPPORT + админы)
  try {
    const data = await apiGet('/users?limit=100');
    // Фильтруем только тех, у кого есть нужное право — через отдельный запрос
    // (у нас нет эндпоинта «пользователи с правом», используем простой подход)
    // Пока просто все активные — упростим позже.
    state.supportUsers = (data.items ?? []).filter((u) => u.isActive);
  } catch {
    state.supportUsers = [];
  }
}

// ============================================================
// Действия
// ============================================================

function bindEvents() {
  // Форма комментария — привязка в renderTicket
}

function bindTicketEvents() {
  // Форма комментария
  const commentForm = document.getElementById('comment-form');
  if (commentForm) {
    const submitBtn = document.getElementById('comment-submit');
    commentForm.addEventListener(
      'submit',
      withLoading(submitBtn, async (e) => {
        e.preventDefault();
        await onAddComment();
      }),
    );
  }

  // Удаление комментария
  document.querySelectorAll('[data-delete-comment]').forEach((btn) => {
    btn.addEventListener('click', () =>
      onDeleteComment(btn.dataset.deleteComment),
    );
  });

  // Действия SUPPORT
  const assignBtn = document.getElementById('action-assign-btn');
  if (assignBtn) assignBtn.addEventListener('click', openAssignModal);

  const statusBtn = document.getElementById('action-status-btn');
  if (statusBtn) statusBtn.addEventListener('click', openStatusModal);

  const priorityBtn = document.getElementById('action-priority-btn');
  if (priorityBtn) priorityBtn.addEventListener('click', openPriorityModal);
}

async function onAddComment() {
  const errorBox = document.getElementById('comment-error');
  errorBox.classList.add('d-none');

  const content = document.getElementById('comment-content').value.trim();
  const isInternal = document.getElementById('comment-internal')?.checked ?? false;

  if (!content) {
    errorBox.textContent = 'Введите комментарий';
    errorBox.classList.remove('d-none');
    return;
  }

  try {
    await apiPost(`/tickets/${state.ticketId}/comments`, {
      content,
      isInternal,
    });
    toast('Комментарий добавлен', 'success');
    document.getElementById('comment-content').value = '';
    if (document.getElementById('comment-internal')) {
      document.getElementById('comment-internal').checked = false;
    }
    await loadTicket();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось добавить комментарий';
    errorBox.classList.remove('d-none');
  }
}

async function onDeleteComment(commentId) {
  const ok = await confirmDialog({
    title: 'Удаление комментария',
    message: 'Удалить этот комментарий?',
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/tickets/comments/${commentId}`);
    toast('Комментарий удалён', 'success');
    await loadTicket();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Модалки
// ============================================================

function initModals() {
  state.assignModal = new Modal(document.getElementById('assign-modal'));
  state.statusModal = new Modal(document.getElementById('status-modal'));
  state.priorityModal = new Modal(document.getElementById('priority-modal'));
}

// --- Назначение исполнителя ---

function renderAssignModal() {
  return `
    <div class="modal fade" id="assign-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="assign-form">
            <div class="modal-header">
              <h5 class="modal-title">Назначить исполнителя</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <label for="assign-select" class="form-label">Исполнитель</label>
              <select id="assign-select" class="form-select">
                <option value="">— Снять назначение —</option>
              </select>
              <div id="assign-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="submit" class="btn btn-primary">Назначить</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

async function openAssignModal() {
  const errorBox = document.getElementById('assign-error');
  errorBox.classList.add('d-none');

  await loadSupportUsers();

  const select = document.getElementById('assign-select');
  select.innerHTML = `
    <option value="">— Снять назначение —</option>
    ${state.supportUsers
      .map(
        (u) =>
          `<option value="${u.id}" ${u.id === state.ticket.assigneeId ? 'selected' : ''}>
            ${escapeHtml(formatUserName(u) || u.email)}
          </option>`,
      )
      .join('')}
  `;

  state.assignModal.show();

  // Обработчик формы — вешаем один раз
  const form = document.getElementById('assign-form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const assigneeId = select.value || null;

    try {
      await apiPatch(`/tickets/${state.ticketId}/assign`, { assigneeId });
      toast('Исполнитель назначен', 'success');
      state.assignModal.hide();
      await loadTicket();
    } catch (err) {
      errorBox.textContent = err.message || 'Не удалось назначить';
      errorBox.classList.remove('d-none');
    }
  };
}

// --- Смена статуса ---

function renderStatusModal() {
  return `
    <div class="modal fade" id="status-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="status-form">
            <div class="modal-header">
              <h5 class="modal-title">Сменить статус</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="status-select" class="form-label">Новый статус</label>
                <select id="status-select" class="form-select" required></select>
              </div>
              <div class="mb-0">
                <label for="status-comment" class="form-label">
                  Комментарий <span class="text-muted small">(опционально)</span>
                </label>
                <textarea id="status-comment" class="form-control"
                          rows="3" placeholder="Причина или пояснение"></textarea>
              </div>
              <div id="status-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="submit" class="btn btn-primary">Сменить</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

function openStatusModal() {
  const errorBox = document.getElementById('status-error');
  errorBox.classList.add('d-none');

  const select = document.getElementById('status-select');
  select.innerHTML = state.statuses
    .filter((s) => s.isActive && s.id !== state.ticket.statusId)
    .map((s) => `<option value="${s.id}">${escapeHtml(s.displayName)}</option>`)
    .join('');

  document.getElementById('status-comment').value = '';

  state.statusModal.show();

  const form = document.getElementById('status-form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const statusId = select.value;
    const comment = document.getElementById('status-comment').value.trim();

    if (!statusId) {
      errorBox.textContent = 'Выберите статус';
      errorBox.classList.remove('d-none');
      return;
    }

    try {
      await apiPatch(`/tickets/${state.ticketId}/status`, {
        statusId,
        comment: comment || undefined,
      });
      toast('Статус изменён', 'success');
      state.statusModal.hide();
      await loadTicket();
    } catch (err) {
      errorBox.textContent = err.message || 'Не удалось сменить статус';
      errorBox.classList.remove('d-none');
    }
  };
}

// --- Смена приоритета ---

function renderPriorityModal() {
  return `
    <div class="modal fade" id="priority-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="priority-form">
            <div class="modal-header">
              <h5 class="modal-title">Сменить приоритет</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"></button>
            </div>
            <div class="modal-body">
              <label for="priority-select" class="form-label">Новый приоритет</label>
              <select id="priority-select" class="form-select" required></select>
              <div class="form-text">
                При смене приоритета SLA-сроки пересчитываются от текущего момента.
              </div>
              <div id="priority-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">Отмена</button>
              <button type="submit" class="btn btn-primary">Сменить</button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

function openPriorityModal() {
  const errorBox = document.getElementById('priority-error');
  errorBox.classList.add('d-none');

  const select = document.getElementById('priority-select');
  select.innerHTML = state.priorities
    .filter((p) => p.isActive && p.id !== state.ticket.priorityId)
    .map(
      (p) =>
        `<option value="${p.id}">${escapeHtml(p.displayName)} (${p.responseHours}ч / ${p.resolutionHours}ч)</option>`,
    )
    .join('');

  state.priorityModal.show();

  const form = document.getElementById('priority-form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    const priorityId = select.value;

    if (!priorityId) {
      errorBox.textContent = 'Выберите приоритет';
      errorBox.classList.remove('d-none');
      return;
    }

    try {
      await apiPatch(`/tickets/${state.ticketId}/priority`, { priorityId });
      toast('Приоритет изменён', 'success');
      state.priorityModal.hide();
      await loadTicket();
    } catch (err) {
      errorBox.textContent = err.message || 'Не удалось сменить приоритет';
      errorBox.classList.remove('d-none');
    }
  };
}

// ============================================================
// Ошибка
// ============================================================

function showFatal(message) {
  document.querySelector('main')?.insertAdjacentHTML(
    'beforeend',
    `
    <div class="text-center py-5">
      <h1 class="display-4 text-muted">Ошибка</h1>
      <p class="lead">${escapeHtml(message)}</p>
      <a href="/tickets.html" class="btn btn-primary">К списку заявок</a>
    </div>
  `,
  );
}
