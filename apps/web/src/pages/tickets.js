import {
  apiGet,
  apiPost,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { Modal } from 'bootstrap';
import { formatDateTime, formatRelative, formatUserName, escapeHtml} from '../lib/format.js';
import { renderAvatar } from '../lib/avatar.js';

const state = {
  // Данные
  tickets: [],
  total: 0,
  page: 1,
  limit: 20,
  pages: 0,

  // Фильтры
  search: '',
  statusFilter: '',
  priorityFilter: '',
  categoryFilter: '',

  // Справочники
  statuses: [],
  priorities: [],
  categories: [],

  // Модалки
  createModal: null,
};

(async function init() {
  try {
    await requirePermission('tickets.view.own');

    renderLayout({
      title: 'Мои заявки',
      activeMenu: 'tickets',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModals();

    await loadDictionaries();
    await loadTickets();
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
        <li class="breadcrumb-item active">Мои заявки</li>
      </ol>
    </nav>

    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">Мои заявки</h1>
      <button type="button" id="create-btn" class="btn btn-primary">
        <i class="bi bi-plus-lg me-1"></i> Создать заявку
      </button>
    </div>

    <div class="card">
      <div class="card-header">
        <div class="row g-2 align-items-center">
          <div class="col-md-4">
            <div class="input-group input-group-sm">
              <span class="input-group-text"><i class="bi bi-search"></i></span>
              <input type="search" class="form-control" id="search-input"
                     placeholder="Поиск по номеру или заголовку..." />
            </div>
          </div>
          <div class="col-md-3">
            <select class="form-select form-select-sm" id="status-filter">
              <option value="">Все статусы</option>
            </select>
          </div>
          <div class="col-md-3">
            <select class="form-select form-select-sm" id="priority-filter">
              <option value="">Все приоритеты</option>
            </select>
          </div>
          <div class="col-md-2 text-end">
            <span class="text-muted small" id="total-counter"></span>
          </div>
        </div>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>

      <div class="card-footer" id="pagination-container"></div>
    </div>

    ${renderCreateModal()}
  `;
}

function renderCreateModal() {
  return `
    <div class="modal fade" id="create-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <form id="create-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">Новая заявка</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="ticket-title" class="form-label">
                  Тема <span class="text-danger">*</span>
                </label>
                <input type="text" id="ticket-title" class="form-control"
                       maxlength="200" required
                       placeholder="Кратко опишите суть проблемы" />
              </div>

              <div class="row g-3 mb-3">
                <div class="col-md-6">
                  <label for="ticket-category" class="form-label">
                    Категория <span class="text-danger">*</span>
                  </label>
                  <select id="ticket-category" class="form-select" required></select>
                </div>
                <div class="col-md-6">
                  <label for="ticket-priority" class="form-label">
                    Приоритет <span class="text-danger">*</span>
                  </label>
                  <select id="ticket-priority" class="form-select" required></select>
                </div>
              </div>

              <div class="mb-0">
                <label for="ticket-description" class="form-label">
                  Описание <span class="text-danger">*</span>
                </label>
                <textarea id="ticket-description" class="form-control"
                          rows="6" maxlength="20000" required
                          placeholder="Подробно опишите проблему: что случилось, когда, что уже пробовали."></textarea>
                <div class="form-text">
                  Чем подробнее, тем быстрее решим.
                </div>
              </div>

              <div id="create-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="create-submit" class="btn btn-primary">
                <i class="bi bi-check-lg me-1"></i> Создать
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Привязка
// ============================================================

function bindToolbar() {
  const searchInput = document.getElementById('search-input');
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadTickets();
    }, 350);
  });

  document.getElementById('status-filter').addEventListener('change', (e) => {
    state.statusFilter = e.target.value;
    state.page = 1;
    loadTickets();
  });

  document.getElementById('priority-filter').addEventListener('change', (e) => {
    state.priorityFilter = e.target.value;
    state.page = 1;
    loadTickets();
  });

  document.getElementById('create-btn').addEventListener('click', () => {
    openCreateModal();
  });

  const form = document.getElementById('create-form');
  const submitBtn = document.getElementById('create-submit');
  form.addEventListener(
    'submit',
    withLoading(submitBtn, async (e) => {
      e.preventDefault();
      await onCreate();
    }),
  );
}

function initModals() {
  state.createModal = new Modal(document.getElementById('create-modal'));
}

// ============================================================
// Загрузка справочников
// ============================================================

async function loadDictionaries() {
  try {
    const data = await apiGet('/tickets/dictionaries');
    state.statuses = data.statuses ?? [];
    state.priorities = data.priorities ?? [];
    state.categories = data.categories ?? [];
  } catch (e) {
    console.warn('Не удалось загрузить справочники заявок', e);
  }

  const statusFilter = document.getElementById('status-filter');
  statusFilter.innerHTML = `
    <option value="">Все статусы</option>
    ${state.statuses
      .map(
        (s) =>
          `<option value="${s.id}">${escapeHtml(s.displayName)}</option>`,
      )
      .join('')}
  `;

  const priorityFilter = document.getElementById('priority-filter');
  priorityFilter.innerHTML = `
    <option value="">Все приоритеты</option>
    ${state.priorities
      .map(
        (p) =>
          `<option value="${p.id}">${escapeHtml(p.displayName)}</option>`,
      )
      .join('')}
  `;
}

// ============================================================
// Список заявок
// ============================================================

async function loadTickets() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  const params = new URLSearchParams({
    page: state.page,
    limit: state.limit,
    scope: 'my',
  });
  if (state.search) params.set('search', state.search);
  if (state.statusFilter) params.set('statusId', state.statusFilter);
  if (state.priorityFilter) params.set('priorityId', state.priorityFilter);

  try {
    const data = await apiGet(`/tickets?${params.toString()}`);
    state.tickets = data.items ?? [];
    state.total = data.total ?? 0;
    state.pages = data.pages ?? 0;

    renderList();
    renderPagination(data);
    updateCounter();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function updateCounter() {
  const el = document.getElementById('total-counter');
  if (el) el.textContent = `Всего: ${state.total}`;
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.tickets.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Заявок пока нет</p>
        <button type="button" class="btn btn-primary btn-sm"
                onclick="document.getElementById('create-btn')?.click()">
          Создать первую заявку
        </button>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th style="width: 80px;">#</th>
            <th>Тема</th>
            <th>Категория</th>
            <th>Приоритет</th>
            <th>Статус</th>
            <th>Обновлено</th>
            <th>Исполнитель</th>
          </tr>
        </thead>
        <tbody>
          ${state.tickets.map(renderRow).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('[data-ticket-id]').forEach((row) => {
    row.addEventListener('click', () => {
      const id = row.dataset.ticketId;
      window.location.href = `/tickets-view.html?id=${id}`;
    });
  });
}

function renderRow(t) {
  const priorityBadge = `
    <span class="badge" style="background-color: ${escapeHtml(t.priority.color)};">
      ${escapeHtml(t.priority.displayName)}
    </span>
  `;

  const statusBadge = renderStatusBadge(t.status);
  const overdue = t.isResolutionOverdue || t.isResponseOverdue;

  const assignee = t.assignee
    ? formatUserName(t.assignee) || t.assignee.email
    : '<span class="text-muted small">не назначен</span>';

  return `
    <tr style="cursor: pointer;" data-ticket-id="${t.id}">
      <td>
        <span class="fw-medium">#${t.number}</span>
        ${overdue ? '<br><span class="badge text-bg-danger" style="font-size:9px;">просрочена</span>' : ''}
      </td>
      <td>
        <div class="fw-medium">${escapeHtml(t.title)}</div>
        <div class="text-muted small">
          ${t._count?.comments ? `💬 ${t._count.comments}` : ''}
        </div>
      </td>
      <td class="small">${escapeHtml(t.category.displayName)}</td>
      <td>${priorityBadge}</td>
      <td>${statusBadge}</td>
      <td class="small text-muted">${formatRelative(t.updatedAt)}</td>
      <td class="small">${assignee}</td>
    </tr>
  `;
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
      <div class="text-muted small">Страница ${data.page} из ${data.pages}</div>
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
      loadTickets();
    });
  });
}

// ============================================================
// Создание заявки
// ============================================================

function openCreateModal() {
  const errorBox = document.getElementById('create-error');
  errorBox.classList.add('d-none');

  document.getElementById('ticket-title').value = '';
  document.getElementById('ticket-description').value = '';

  const categorySelect = document.getElementById('ticket-category');
  categorySelect.innerHTML = `
    <option value="">— Выберите —</option>
    ${state.categories
      .filter((c) => c.isActive)
      .map(
        (c) =>
          `<option value="${c.id}">${escapeHtml(c.displayName)}</option>`,
      )
      .join('')}
  `;

  const prioritySelect = document.getElementById('ticket-priority');
  prioritySelect.innerHTML = `
    <option value="">— Выберите —</option>
    ${state.priorities
      .filter((p) => p.isActive)
      .map(
        (p) =>
          `<option value="${p.id}">${escapeHtml(p.displayName)} (${p.responseHours}ч / ${p.resolutionHours}ч)</option>`,
      )
      .join('')}
  `;

  const medium = state.priorities.find((p) => p.name === 'medium');
  if (medium) prioritySelect.value = medium.id;

  state.createModal.show();

  setTimeout(() => document.getElementById('ticket-title').focus(), 200);
}

async function onCreate() {
  const errorBox = document.getElementById('create-error');
  errorBox.classList.add('d-none');

  const title = document.getElementById('ticket-title').value.trim();
  const description = document.getElementById('ticket-description').value.trim();
  const categoryId = document.getElementById('ticket-category').value;
  const priorityId = document.getElementById('ticket-priority').value;

  if (!title || title.length < 3) {
    return showError('Тема должна быть не короче 3 символов');
  }
  if (!description || description.length < 10) {
    return showError('Описание должно быть не короче 10 символов');
  }
  if (!categoryId) return showError('Выберите категорию');
  if (!priorityId) return showError('Выберите приоритет');

  try {
    const created = await apiPost('/tickets', {
      title,
      description,
      categoryId,
      priorityId,
    });

    toast(`Заявка #${created.number} создана`, 'success');
    state.createModal.hide();
    await loadTickets();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось создать заявку';
    errorBox.classList.remove('d-none');
  }
}

function showError(message) {
  const errorBox = document.getElementById('create-error');
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}
