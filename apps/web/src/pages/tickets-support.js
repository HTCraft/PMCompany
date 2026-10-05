import {
  apiGet,
  apiPatch,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { toast } from '../lib/ui.js';
import { renderLayout, escapeHtml } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { formatDateTime, formatRelative, formatUserName } from '../lib/format.js';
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
  assigneeFilter: '',  // '' | 'unassigned' | 'me'
  overdueOnly: false,

  // Справочники
  statuses: [],
  priorities: [],
  categories: [],

  // Быстрая статистика
  counters: {
    newUnassigned: 0,
    assignedToMe: 0,
    overdue: 0,
    openTotal: 0,
  },

  user: null,
};

(async function init() {
  try {
    state.user = await requirePermission('tickets.view.all');

    renderLayout({
      title: 'Панель поддержки',
      activeMenu: 'tickets-support',
      contentHtml: renderShell(),
    });

    bindToolbar();

    await loadDictionaries();
    await Promise.all([loadTickets(), loadCounters()]);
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
        <li class="breadcrumb-item active">Панель поддержки</li>
      </ol>
    </nav>

    <div class="d-flex justify-content-between align-items-center mb-3">
      <h1 class="h4 mb-0">Панель поддержки</h1>
      <a href="/tickets.html" class="btn btn-outline-secondary btn-sm">
        <i class="bi bi-person me-1"></i> Мои заявки
      </a>
    </div>

    <!-- Быстрые счётчики -->
    <div class="row g-2 mb-3" id="counters">
      ${renderCountersSkeleton()}
    </div>

    <div class="card">
      <div class="card-header">
        <div class="row g-2 align-items-center">
          <div class="col-md-3">
            <div class="input-group input-group-sm">
              <span class="input-group-text"><i class="bi bi-search"></i></span>
              <input type="search" class="form-control" id="search-input"
                     placeholder="Поиск..." />
            </div>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" id="status-filter">
              <option value="">Все статусы</option>
            </select>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" id="priority-filter">
              <option value="">Все приоритеты</option>
            </select>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" id="category-filter">
              <option value="">Все категории</option>
            </select>
          </div>
          <div class="col-md-2">
            <select class="form-select form-select-sm" id="assignee-filter">
              <option value="">Все исполнители</option>
              <option value="unassigned">Не назначены</option>
              <option value="me">Назначены на меня</option>
            </select>
          </div>
          <div class="col-md-1 text-end">
            <span class="text-muted small" id="total-counter"></span>
          </div>
        </div>

        <div class="mt-2 d-flex align-items-center gap-3 small">
          <div class="form-check form-switch mb-0">
            <input type="checkbox" class="form-check-input" id="overdue-filter" />
            <label class="form-check-label text-danger" for="overdue-filter">
              Только просроченные
            </label>
          </div>
          <button type="button" class="btn btn-link btn-sm p-0 text-muted"
                  id="reset-filters-btn">
            <i class="bi bi-x-lg me-1"></i> Сбросить фильтры
          </button>
        </div>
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

function renderCountersSkeleton() {
  return `
    <div class="col-md-3">
      <div class="card text-bg-light">
        <div class="card-body py-2">
          <div class="text-muted small">Загрузка...</div>
        </div>
      </div>
    </div>
    <div class="col-md-3">
      <div class="card text-bg-light">
        <div class="card-body py-2">
          <div class="text-muted small">Загрузка...</div>
        </div>
      </div>
    </div>
    <div class="col-md-3">
      <div class="card text-bg-light">
        <div class="card-body py-2">
          <div class="text-muted small">Загрузка...</div>
        </div>
      </div>
    </div>
    <div class="col-md-3">
      <div class="card text-bg-light">
        <div class="card-body py-2">
          <div class="text-muted small">Загрузка...</div>
        </div>
      </div>
    </div>
  `;
}

function renderCounters() {
  const container = document.getElementById('counters');
  if (!container) return;

  container.innerHTML = `
    <div class="col-md-3">
      <div class="card text-bg-primary cursor-pointer" data-counter="newUnassigned">
        <div class="card-body py-2">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="h4 mb-0">${state.counters.newUnassigned}</div>
              <div class="small">Новые без исполнителя</div>
            </div>
            <i class="bi bi-inbox fs-2 opacity-50"></i>
          </div>
        </div>
      </div>
    </div>

    <div class="col-md-3">
      <div class="card text-bg-warning cursor-pointer" data-counter="assignedToMe">
        <div class="card-body py-2">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="h4 mb-0">${state.counters.assignedToMe}</div>
              <div class="small">В работе у меня</div>
            </div>
            <i class="bi bi-person-check fs-2 opacity-50"></i>
          </div>
        </div>
      </div>
    </div>

    <div class="col-md-3">
      <div class="card text-bg-danger cursor-pointer" data-counter="overdue">
        <div class="card-body py-2">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="h4 mb-0">${state.counters.overdue}</div>
              <div class="small">Просрочено</div>
            </div>
            <i class="bi bi-exclamation-triangle fs-2 opacity-50"></i>
          </div>
        </div>
      </div>
    </div>

    <div class="col-md-3">
      <div class="card text-bg-secondary cursor-pointer" data-counter="openTotal">
        <div class="card-body py-2">
          <div class="d-flex justify-content-between align-items-center">
            <div>
              <div class="h4 mb-0">${state.counters.openTotal}</div>
              <div class="small">Всего открытых</div>
            </div>
            <i class="bi bi-list-task fs-2 opacity-50"></i>
          </div>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll('[data-counter]').forEach((el) => {
    el.addEventListener('click', () => applyCounterFilter(el.dataset.counter));
  });
}

// ============================================================
// Применение быстрых фильтров по счётчикам
// ============================================================

function applyCounterFilter(counter) {
  // Сбрасываем фильтры
  state.statusFilter = '';
  state.priorityFilter = '';
  state.categoryFilter = '';
  state.assigneeFilter = '';
  state.overdueOnly = false;

  // Ставим нужное
  if (counter === 'newUnassigned') {
    const newStatus = state.statuses.find((s) => s.name === 'new');
    if (newStatus) state.statusFilter = newStatus.id;
    state.assigneeFilter = 'unassigned';
  } else if (counter === 'assignedToMe') {
    state.assigneeFilter = 'me';
  } else if (counter === 'overdue') {
    state.overdueOnly = true;
  }
  // openTotal — все открытые, ничего не ставим

  // Синхронизируем UI фильтров
  document.getElementById('status-filter').value = state.statusFilter;
  document.getElementById('priority-filter').value = '';
  document.getElementById('category-filter').value = '';
  document.getElementById('assignee-filter').value = state.assigneeFilter;
  document.getElementById('overdue-filter').checked = state.overdueOnly;

  state.page = 1;
  loadTickets();
}

// ============================================================
// Привязка фильтров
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

  document.getElementById('category-filter').addEventListener('change', (e) => {
    state.categoryFilter = e.target.value;
    state.page = 1;
    loadTickets();
  });

  document.getElementById('assignee-filter').addEventListener('change', (e) => {
    state.assigneeFilter = e.target.value;
    state.page = 1;
    loadTickets();
  });

  document.getElementById('overdue-filter').addEventListener('change', (e) => {
    state.overdueOnly = e.target.checked;
    state.page = 1;
    loadTickets();
  });

  document.getElementById('reset-filters-btn').addEventListener('click', () => {
    state.search = '';
    state.statusFilter = '';
    state.priorityFilter = '';
    state.categoryFilter = '';
    state.assigneeFilter = '';
    state.overdueOnly = false;
    state.page = 1;

    document.getElementById('search-input').value = '';
    document.getElementById('status-filter').value = '';
    document.getElementById('priority-filter').value = '';
    document.getElementById('category-filter').value = '';
    document.getElementById('assignee-filter').value = '';
    document.getElementById('overdue-filter').checked = false;

    loadTickets();
  });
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
    console.warn('Не удалось загрузить справочники:', e);
  }

  const statusFilter = document.getElementById('status-filter');
  statusFilter.innerHTML = `
    <option value="">Все статусы</option>
    ${state.statuses
      .map((s) => `<option value="${s.id}">${escapeHtml(s.displayName)}</option>`)
      .join('')}
  `;

  const priorityFilter = document.getElementById('priority-filter');
  priorityFilter.innerHTML = `
    <option value="">Все приоритеты</option>
    ${state.priorities
      .map((p) => `<option value="${p.id}">${escapeHtml(p.displayName)}</option>`)
      .join('')}
  `;

  const categoryFilter = document.getElementById('category-filter');
  categoryFilter.innerHTML = `
    <option value="">Все категории</option>
    ${state.categories
      .map((c) => `<option value="${c.id}">${escapeHtml(c.displayName)}</option>`)
      .join('')}
  `;
}

// ============================================================
// Загрузка счётчиков
// ============================================================

async function loadCounters() {
  try {
    // Параллельно — 4 запроса с limit=1, нам нужен только total
    const [newUnassigned, assignedToMe, overdue, openTotal] = await Promise.all([
      apiGet('/tickets?scope=all&limit=1&assigneeId=none&statusName=new').catch(() => null),
      apiGet('/tickets?scope=assigned&limit=1').catch(() => null),
      apiGet('/tickets?scope=all&limit=1&overdueOnly=true').catch(() => null),
      apiGet('/tickets?scope=all&limit=1&openOnly=true').catch(() => null),
    ]);

    state.counters.newUnassigned = newUnassigned?.total ?? 0;
    state.counters.assignedToMe = assignedToMe?.total ?? 0;
    state.counters.overdue = overdue?.total ?? 0;
    state.counters.openTotal = openTotal?.total ?? 0;
  } catch (e) {
    console.warn('Не удалось загрузить счётчики:', e);
  }

  renderCounters();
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
    scope: 'all',
  });
  if (state.search) params.set('search', state.search);
  if (state.statusFilter) params.set('statusId', state.statusFilter);
  if (state.priorityFilter) params.set('priorityId', state.priorityFilter);
  if (state.categoryFilter) params.set('categoryId', state.categoryFilter);
  if (state.overdueOnly) params.set('overdueOnly', 'true');

  if (state.assigneeFilter === 'me') {
    params.set('assigneeId', state.user.id);
  } else if (state.assigneeFilter === 'unassigned') {
    params.set('unassigned', 'true');
  }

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
        <p class="mt-2">Заявок не найдено</p>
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
            <th>Автор</th>
            <th>Категория</th>
            <th>Приоритет</th>
            <th>Статус</th>
            <th>Исполнитель</th>
            <th>Обновлено</th>
            <th class="text-end" style="width: 60px;"></th>
          </tr>
        </thead>
        <tbody>
          ${state.tickets.map(renderRow).join('')}
        </tbody>
      </table>
    </div>
  `;

  // Клик по строке → карточка
  container.querySelectorAll('[data-ticket-id]').forEach((row) => {
    row.addEventListener('click', (e) => {
      if (e.target.closest('[data-action]')) return;
      window.location.href = `/tickets-view.html?id=${row.dataset.ticketId}`;
    });
  });

  // Быстрые действия
  container.querySelectorAll('[data-action="assign-me"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onAssignToMe(btn.dataset.id);
    });
  });

  initDropdowns(container);
}

function renderRow(t) {
  const overdue = t.isResolutionOverdue || t.isResponseOverdue;

  const priorityBadge = `
    <span class="badge" style="background-color: ${escapeHtml(t.priority.color)};">
      ${escapeHtml(t.priority.displayName)}
    </span>
  `;

  const statusBadge = renderStatusBadge(t.status);

  const author = t.author
    ? formatUserName(t.author) || t.author.email
    : '—';

  const assigneeCell = t.assignee
    ? `
      <div class="d-flex align-items-center gap-1 small">
        ${renderAvatar(t.assignee, { size: 22, imageSize: 'small' })}
        <span>${escapeHtml(formatUserName(t.assignee) || t.assignee.email)}</span>
      </div>
    `
    : '<span class="badge text-bg-light text-dark">не назначен</span>';

  // Кнопка быстрого действия — если заявка не назначена на меня и не финальная
  const showAssignMe =
    !t.status.isFinal &&
    t.assigneeId !== state.user.id;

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
      <td class="small">${escapeHtml(author)}</td>
      <td class="small">${escapeHtml(t.category.displayName)}</td>
      <td>${priorityBadge}</td>
      <td>${statusBadge}</td>
      <td>${assigneeCell}</td>
      <td class="small text-muted">${formatRelative(t.updatedAt)}</td>
      <td class="text-end">
        ${
          showAssignMe
            ? `
          <button type="button" class="btn btn-sm btn-outline-primary"
                  data-action="assign-me" data-id="${t.id}"
                  title="Назначить на себя">
            <i class="bi bi-person-plus"></i>
          </button>
        `
            : ''
        }
      </td>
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
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

// ============================================================
// Действия
// ============================================================

async function onAssignToMe(ticketId) {
  try {
    await apiPatch(`/tickets/${ticketId}/assign`, {
      assigneeId: state.user.id,
    });
    toast('Заявка назначена на вас', 'success');
    await Promise.all([loadTickets(), loadCounters()]);
  } catch (e) {
    toast(e.message || 'Не удалось назначить', 'error');
  }
}