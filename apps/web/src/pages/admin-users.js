import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { getCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout, escapeHtml } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import { formatUserName, formatDateTime } from '../lib/format.js';

// ============================================================
// Состояние
// ============================================================

const state = {
  // Список
  users: [],
  total: 0,
  page: 1,
  limit: 20,
  pages: 0,

  // Фильтры
  search: '',
  roleFilter: '',
  unitFilter: '',

  // Данные для фильтров
  roles: [],
  companies: [],
  units: [],

  // Права
  permissions: [],

  // Выбранный пользователь (для карточки/редактирования)
  selectedUser: null,
  editingUserId: null,

  // Модалки
  modals: {
    view: null,
    edit: null,
    roles: null,
    units: null,
  },
};

// ============================================================
// Инициализация
// ============================================================

(async function init() {
  try {
    const user = await requirePermission('users.view');
    state.permissions = user.permissions ?? [];

    renderLayout({
      title: 'Пользователи',
      activeMenu: 'users',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModals();

    await loadInitialData();
    await loadUsers();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка страницы
// ============================================================

function renderShell() {
  const canManageUnits = hasPermission('organizations.member.manage');

  return `
    <nav aria-label="breadcrumb">
      <ol class="breadcrumb">
        <li class="breadcrumb-item"><a href="/">Главная</a></li>
        <li class="breadcrumb-item active">Пользователи</li>
      </ol>
    </nav>

    <div class="card">
      <div class="card-header">
        <div class="row g-2 align-items-center">
          <div class="col-md-4">
            <div class="input-group input-group-sm">
              <span class="input-group-text"><i class="bi bi-search"></i></span>
              <input type="search" class="form-control" id="search-input"
                     placeholder="Поиск по email, имени, фамилии..." />
            </div>
          </div>
          <div class="col-md-3">
            <select class="form-select form-select-sm" id="role-filter">
              <option value="">Все роли</option>
            </select>
          </div>
          ${
            canManageUnits
              ? `
            <div class="col-md-3">
              <select class="form-select form-select-sm" id="unit-filter">
                <option value="">Все подразделения</option>
              </select>
            </div>
          `
              : '<div class="col-md-3"></div>'
          }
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

    ${renderViewModal()}
    ${renderEditModal()}
    ${renderRolesModal()}
    ${renderUnitsModal()}
  `;
}

// ============================================================
// Модалка просмотра (карточка пользователя)
// ============================================================

function renderViewModal() {
  return `
    <div class="modal fade" id="view-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title" id="view-modal-title">Пользователь</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body" id="view-modal-body"></div>
          <div class="modal-footer" id="view-modal-footer"></div>
        </div>
      </div>
    </div>
  `;
}

// ============================================================
// Модалка редактирования
// ============================================================

function renderEditModal() {
  return `
    <div class="modal fade" id="edit-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="edit-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">Редактирование пользователя</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="edit-email" class="form-label">
                  Email <span class="text-danger">*</span>
                </label>
                <input type="email" id="edit-email" class="form-control" required />
              </div>

              <div class="row g-3">
                <div class="col-md-4">
                  <label for="edit-firstName" class="form-label">Имя</label>
                  <input type="text" id="edit-firstName" class="form-control"
                         maxlength="50" />
                </div>
                <div class="col-md-4">
                  <label for="edit-middleName" class="form-label">Отчество</label>
                  <input type="text" id="edit-middleName" class="form-control"
                         maxlength="50" />
                </div>
                <div class="col-md-4">
                  <label for="edit-lastName" class="form-label">Фамилия</label>
                  <input type="text" id="edit-lastName" class="form-control"
                         maxlength="50" />
                </div>
              </div>

              <div class="row g-3 mt-1">
                <div class="col-md-6">
                  <label for="edit-phoneNumber" class="form-label">Телефон</label>
                  <input type="text" id="edit-phoneNumber" class="form-control"
                         maxlength="20" />
                </div>
                <div class="col-md-6">
                  <label for="edit-dateOfBirth" class="form-label">Дата рождения</label>
                  <input type="date" id="edit-dateOfBirth" class="form-control" />
                </div>
              </div>

              <div class="form-check form-switch mt-3">
                <input type="checkbox" class="form-check-input" id="edit-isActive" />
                <label class="form-check-label" for="edit-isActive">
                  Учётная запись активна
                </label>
              </div>

              <div id="edit-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="edit-save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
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

function bindToolbar() {
  // Поиск
  const searchInput = document.getElementById('search-input');
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.search = searchInput.value.trim();
      state.page = 1;
      loadUsers();
    }, 350);
  });

  // Фильтр по роли
  const roleFilter = document.getElementById('role-filter');
  roleFilter.addEventListener('change', () => {
    state.roleFilter = roleFilter.value;
    state.page = 1;
    loadUsers();
  });

  // Фильтр по подразделению
  const unitFilter = document.getElementById('unit-filter');
  if (unitFilter) {
    unitFilter.addEventListener('change', () => {
      state.unitFilter = unitFilter.value;
      state.page = 1;
      loadUsers();
    });
  }

  // Форма ролей
  const rolesForm = document.getElementById('roles-form');
  const rolesSaveBtn = document.getElementById('roles-save-btn');
  if (rolesForm) {
    rolesForm.addEventListener(
      'submit',
      withLoading(rolesSaveBtn, async (e) => {
        e.preventDefault();
        await onSaveRoles();
      }),
    );
  }

  // Форма редактирования
  const editForm = document.getElementById('edit-form');
  const editSaveBtn = document.getElementById('edit-save-btn');
  editForm.addEventListener(
    'submit',
    withLoading(editSaveBtn, async (e) => {
      e.preventDefault();
      await onSaveEdit();
    }),
  );
}

function initModals() {
  state.modals.view = new Modal(document.getElementById('view-modal'));
  state.modals.edit = new Modal(document.getElementById('edit-modal'));
  state.modals.roles = new Modal(document.getElementById('roles-modal'));
  state.modals.units = new Modal(document.getElementById('units-modal'));
}

// ============================================================
// Загрузка данных
// ============================================================

async function loadInitialData() {
  try {
    // Роли для фильтра
    const roles = await apiGet('/rbac/roles').catch(() => []);
    state.roles = Array.isArray(roles) ? roles : [];

    const roleFilter = document.getElementById('role-filter');
    if (roleFilter) {
      roleFilter.innerHTML = `
        <option value="">Все роли</option>
        ${state.roles
          .map(
            (r) =>
              `<option value="${escapeHtml(r.name)}">${escapeHtml(r.displayName)}</option>`,
          )
          .join('')}
      `;
    }

    // Компании и узлы для фильтра по подразделению
    if (hasPermission('organizations.member.manage')) {
      try {
        const companies = await apiGet('/organizations/companies');
        state.companies = companies;

        // Собираем все узлы всех компаний
        const allUnits = [];
        for (const c of companies) {
          try {
            const tree = await apiGet(`/organizations/companies/${c.id}/tree`);
            collectUnits(tree, allUnits);
          } catch {
            // пропускаем
          }
        }
        state.units = allUnits;

        const unitFilter = document.getElementById('unit-filter');
        if (unitFilter) {
          unitFilter.innerHTML = `
            <option value="">Все подразделения</option>
            ${allUnits
              .map(
                (u) =>
                  `<option value="${u.id}">${'— '.repeat(u.level ?? 0)}${escapeHtml(u.displayName)}</option>`,
              )
              .join('')}
          `;
        }
      } catch {
        // нет доступа к оргструктуре — не страшно
      }
    }
  } catch (e) {
    console.error('Не удалось загрузить справочники:', e);
  }
}

function collectUnits(node, result) {
  if (!node) return;
  result.push({
    id: node.id,
    displayName: node.displayName,
    level: node.level ?? 0,
  });
  for (const child of node.children || []) {
    collectUnits(child, result);
  }
}

async function loadUsers() {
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
  if (state.search) params.set('search', state.search);

  try {
    // Загружаем список пользователей
    const data = await apiGet(`/users?${params.toString()}`);

    // Если есть фильтр по роли или подразделению — фильтруем на клиенте
    // (в API пока нет этих фильтров; если нужно — расширим бэкенд)
    let items = data.items ?? [];

    if (state.roleFilter) {
      // Требуется, чтобы в данных пользователя были роли
      // Если API не возвращает роли — фильтр не сработает
      items = items.filter((u) =>
        (u.roles ?? []).includes(state.roleFilter),
      );
    }

    if (state.unitFilter) {
      // Требуется, чтобы в данных были подразделения
      // Если нет — нужно доп. загрузка
      items = await filterUsersByUnit(items, state.unitFilter);
    }

    state.users = items;
    state.total = data.total ?? items.length;
    state.pages = data.pages ?? 1;

    renderList();
    renderPagination(data);
    updateCounter();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

/**
 * Фильтр пользователей по подразделению.
 * Для каждого пользователя загружаем его подразделения и проверяем, есть ли нужное.
 */
async function filterUsersByUnit(users, unitId) {
  const filtered = [];
  for (const u of users) {
    try {
      const units = await apiGet(`/organizations/my?userId=${u.id}`);
      if (units.some((x) => x.unit.id === unitId)) {
        filtered.push(u);
      }
    } catch {
      // пропускаем
    }
  }
  return filtered;
}

function updateCounter() {
  const el = document.getElementById('total-counter');
  if (el) el.textContent = `Всего: ${state.total}`;
}

// ============================================================
// Рендер списка
// ============================================================

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.users.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Пользователи не найдены</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th style="width: 50px;"></th>
            <th>Пользователь</th>
            <th>Роли</th>
            <th>Статус</th>
            <th>Регистрация</th>
            <th class="text-end">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${state.users.map(renderRow).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAction(btn.dataset.action, btn.dataset.id);
    });
  });

  initDropdowns(container);

    // Клик по строке — открыть карточку
  container.querySelectorAll('tr[data-user-id]').forEach((row) => {
    row.addEventListener('click', (e) => {
      // Игнорируем клики по кнопкам, ссылкам, dropdown-меню
      if (e.target.closest('button, a, .dropdown-menu')) return;
      // Клик по строке — открыть карточку
      handleAction('view', row.dataset.userId);
    });
  });
}

function renderRow(u) {
  const name = formatUserName(u) || u.email;
  const initial = (name ?? '?').charAt(0).toUpperCase();

  const roles = (u.roles ?? [])
    .map((r) => `<span class="badge text-bg-primary me-1">${escapeHtml(r)}</span>`)
    .join('');

  const statusBadge = u.isActive
    ? '<span class="badge text-bg-success">Активен</span>'
    : '<span class="badge text-bg-secondary">Заблокирован</span>';

  return `
    <tr style="cursor: pointer;" data-user-id="${u.id}">
      <td>
        <div class="badge text-bg-secondary rounded-circle d-flex align-items-center justify-content-center"
             style="width: 36px; height: 36px;">
          ${escapeHtml(initial)}
        </div>
      </td>
      <td>
        <div class="fw-medium">${escapeHtml(name)}</div>
        <div class="text-muted small">${escapeHtml(u.email)}</div>
      </td>
      <td>${roles || '<span class="text-muted">—</span>'}</td>
      <td>${statusBadge}</td>
      <td class="small text-muted">${formatDateTime(u.createdAt)}</td>
      <td class="text-end">
        <div class="dropdown">
          <button type="button" class="btn btn-sm btn-outline-secondary"
                  data-bs-toggle="dropdown" data-bs-strategy="fixed">
            <i class="bi bi-three-dots-vertical"></i>
          </button>
                    <ul class="dropdown-menu dropdown-menu-end">
            <li>
              <button type="button" class="dropdown-item"
                      data-action="view" data-id="${u.id}">
                <i class="bi bi-eye me-2"></i> Просмотреть
              </button>
            </li>
            ${
              hasPermission('users.update')
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="edit" data-id="${u.id}">
                  <i class="bi bi-pencil me-2"></i> Редактировать
                </button>
              </li>
            `
                : ''
            }
            ${
              hasPermission('users.delete')
                ? `
              <li><hr class="dropdown-divider"></li>
              <li>
                <button type="button" class="dropdown-item text-danger"
                        data-action="delete" data-id="${u.id}">
                  <i class="bi bi-trash me-2"></i> Удалить
                </button>
              </li>
            `
                : ''
            }
          </ul>
        </div>
      </td>
    </tr>
  `;
}

function renderPagination(data) {
  const container = document.getElementById('pagination-container');
  if (data.pages <= 1) {
    container.innerHTML = `<div class="text-muted small">Всего: ${state.total}</div>`;
    return;
  }

  const prevDisabled = data.page <= 1 ? 'disabled' : '';
  const nextDisabled = data.page >= data.pages ? 'disabled' : '';

  container.innerHTML = `
    <div class="d-flex justify-content-between align-items-center">
      <div class="text-muted small">
        Страница ${data.page} из ${data.pages}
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
      loadUsers();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  });
}

// ============================================================
// Действия
// ============================================================

async function handleAction(action, id) {
  switch (action) {
    case 'view':
      await openViewModal(id);
      break;
    case 'edit':
      await openEditModal(id);
      break;
    case 'delete':
      await onDeleteUser(id);
      break;
  }
}

// ============================================================
// Модалка просмотра
// ============================================================

async function openViewModal(userId) {
  const modalBody = document.getElementById('view-modal-body');
  const modalFooter = document.getElementById('view-modal-footer');
  const modalTitle = document.getElementById('view-modal-title');

  modalBody.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;
  modalFooter.innerHTML = '';
  modalTitle.textContent = 'Загрузка...';

  state.modals.view.show();

  try {
    const user = await apiGet(`/users/${userId}`);
    state.selectedUser = user;

    const name = formatUserName(user) || user.email;
    modalTitle.textContent = name;

    renderViewContent(user);
  } catch (e) {
    modalBody.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderRolesModal() {
  return `
    <div class="modal fade" id="roles-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="roles-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">Роли пользователя</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <p class="text-muted small" id="roles-user-label"></p>
              <div id="roles-list-container">
                <div class="text-center text-muted py-3">
                  <div class="spinner-border spinner-border-sm" role="status"></div>
                </div>
              </div>
              <div id="roles-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="roles-save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}

function renderUnitsModal() {
  return `
    <div class="modal fade" id="units-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">Подразделения пользователя</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body">
            <p class="text-muted small" id="units-user-label"></p>

            <!-- Форма добавления -->
            <div class="border rounded p-3 mb-3 bg-body-tertiary">
              <h6 class="mb-3">
                <i class="bi bi-plus-circle me-2"></i> Добавить в подразделение
              </h6>
              <div class="row g-2">
                <div class="col-md-6">
                  <label for="unit-select" class="form-label small">Подразделение</label>
                  <select id="unit-select" class="form-select form-select-sm">
                    <option value="">— Выберите —</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label for="unit-role-select" class="form-label small">Роль</label>
                  <select id="unit-role-select" class="form-select form-select-sm"></select>
                </div>
                <div class="col-md-2 d-flex align-items-end">
                  <button type="button" id="unit-add-btn" class="btn btn-sm btn-primary w-100">
                    <i class="bi bi-plus-lg"></i>
                  </button>
                </div>
              </div>
            </div>

            <!-- Список текущих подразделений -->
            <h6 class="mb-2">
              <i class="bi bi-list-ul me-2"></i> Текущие подразделения
            </h6>
            <div id="units-list-container">
              <div class="text-center text-muted py-3">
                <div class="spinner-border spinner-border-sm" role="status"></div>
              </div>
            </div>

            <div id="units-error" class="alert alert-danger d-none mt-3 mb-0"></div>
          </div>
          <div class="modal-footer">
            <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
              Закрыть
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function renderViewContent(user) {
  const modalBody = document.getElementById('view-modal-body');
  const modalFooter = document.getElementById('view-modal-footer');

  const name = formatUserName(user) || user.email;
  const initial = (name ?? '?').charAt(0).toUpperCase();

  const address = user.address
    ? [user.address.region, user.address.locality, user.address.street]
        .filter(Boolean)
        .join(', ')
    : null;

  modalBody.innerHTML = `
    <div class="d-flex align-items-start mb-4">
      <div class="badge text-bg-primary rounded-circle d-flex align-items-center justify-content-center me-3"
           style="width: 64px; height: 64px; font-size: 24px;">
        ${escapeHtml(initial)}
      </div>
      <div class="flex-grow-1">
        <h4 class="mb-1">${escapeHtml(name)}</h4>
        <div class="text-muted">${escapeHtml(user.email)}</div>
        <div class="mt-2">
          ${
            user.isActive
              ? '<span class="badge text-bg-success">Активен</span>'
              : '<span class="badge text-bg-secondary">Заблокирован</span>'
          }
        </div>
      </div>
    </div>

    <div class="row g-3 mb-4">
      <div class="col-md-6">
        <h6 class="text-muted small text-uppercase">Личные данные</h6>
        <ul class="list-unstyled small">
          <li><strong>Имя:</strong> ${escapeHtml(user.firstName ?? '—')}</li>
          <li><strong>Отчество:</strong> ${escapeHtml(user.middleName ?? '—')}</li>
          <li><strong>Фамилия:</strong> ${escapeHtml(user.lastName ?? '—')}</li>
          <li><strong>Телефон:</strong> ${escapeHtml(user.phoneNumber ?? '—')}</li>
          <li><strong>Дата рождения:</strong> ${user.dateOfBirth ? formatDateTime(user.dateOfBirth).split(',')[0] : '—'}</li>
          <li><strong>Адрес:</strong> ${escapeHtml(address ?? '—')}</li>
        </ul>
      </div>
      <div class="col-md-6">
        <h6 class="text-muted small text-uppercase">Роли</h6>
        <p>
          ${
            (user.roles ?? []).length
              ? user.roles
                  .map((r) => `<span class="badge text-bg-primary me-1">${escapeHtml(r)}</span>`)
                  .join('')
              : '<span class="text-muted small">нет</span>'
          }
        </p>

        <h6 class="text-muted small text-uppercase mt-3">Подразделения</h6>
        ${
          (user.groups ?? []).length
            ? '<div class="small">' +
              (user.groups ?? [])
                .map(
                  (g) =>
                    `<div>${escapeHtml(g.displayName)} <span class="badge text-bg-light">${escapeHtml(g.role)}</span></div>`,
                )
                .join('') +
              '</div>'
            : '<div class="text-muted small">нет</div>'
        }
      </div>
    </div>

    <div class="text-muted small">
      <i class="bi bi-calendar me-1"></i> Регистрация: ${formatDateTime(user.createdAt)}
    </div>
  `;

    const buttons = [];
  buttons.push(`
    <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
      Закрыть
    </button>
  `);

    if (hasPermission('users.update')) {
    buttons.push(`
      <button type="button" class="btn btn-outline-primary" id="view-roles-btn">
        <i class="bi bi-shield-lock me-1"></i> Роли
      </button>
    `);
  }

  if (hasPermission('organizations.member.manage')) {
    buttons.push(`
      <button type="button" class="btn btn-outline-info" id="view-units-btn">
        <i class="bi bi-diagram-3 me-1"></i> Подразделения
      </button>
    `);
  }

  if (hasPermission('users.update')) {
    buttons.push(`
      <button type="button" class="btn btn-primary" id="view-edit-btn">
        <i class="bi bi-pencil me-1"></i> Редактировать
      </button>
    `);
  }

  modalFooter.innerHTML = buttons.join('');

  const rolesBtn = document.getElementById('view-roles-btn');
  if (rolesBtn) {
    rolesBtn.addEventListener('click', () => {
      state.modals.view.hide();
      openRolesModal(user.id);
    });
  }

  const editBtn = document.getElementById('view-edit-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => {
      state.modals.view.hide();
      openEditModal(user.id);
    });
  }

  const unitsBtn = document.getElementById('view-units-btn');
  if (unitsBtn) {
    unitsBtn.addEventListener('click', () => {
      state.modals.view.hide();
      openUnitsModal(user.id);
    });
  }

  const deleteBtn = document.getElementById('view-delete-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      state.modals.view.hide();
      await onDeleteUser(user.id);
    });
  }
}

// ============================================================
// Модалка редактирования
// ============================================================

async function openEditModal(userId) {
  state.editingUserId = userId;
  const errorBox = document.getElementById('edit-error');
  errorBox.classList.add('d-none');

  try {
    const user = await apiGet(`/users/${userId}`);
    state.selectedUser = user;

    document.getElementById('edit-email').value = user.email ?? '';
    document.getElementById('edit-firstName').value = user.firstName ?? '';
    document.getElementById('edit-middleName').value = user.middleName ?? '';
    document.getElementById('edit-lastName').value = user.lastName ?? '';
    document.getElementById('edit-phoneNumber').value = user.phoneNumber ?? '';
    document.getElementById('edit-dateOfBirth').value = user.dateOfBirth
      ? String(user.dateOfBirth).split('T')[0]
      : '';
    document.getElementById('edit-isActive').checked = user.isActive ?? true;

    state.modals.edit.show();
  } catch (e) {
    toast(e.message || 'Не удалось загрузить пользователя', 'error');
  }
}

async function onSaveEdit() {
  const errorBox = document.getElementById('edit-error');
  errorBox.classList.add('d-none');

  const payload = {
    email: document.getElementById('edit-email').value.trim(),
    firstName: document.getElementById('edit-firstName').value.trim() || undefined,
    middleName: document.getElementById('edit-middleName').value.trim() || undefined,
    lastName: document.getElementById('edit-lastName').value.trim() || undefined,
    phoneNumber: document.getElementById('edit-phoneNumber').value.trim() || undefined,
    dateOfBirth:
      document.getElementById('edit-dateOfBirth').value || undefined,
    isActive: document.getElementById('edit-isActive').checked,
  };

  if (!payload.email) {
    errorBox.textContent = 'Email обязателен';
    errorBox.classList.remove('d-none');
    return;
  }

  try {
    await apiPatch(`/users/${state.editingUserId}`, payload);
    toast('Пользователь обновлён', 'success');
    state.modals.edit.hide();
    await loadUsers();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось сохранить';
    errorBox.classList.remove('d-none');
  }
}

// ============================================================
// Управление ролями
// ============================================================

async function openRolesModal(userId) {
  const label = document.getElementById('roles-user-label');
  const container = document.getElementById('roles-list-container');
  const errorBox = document.getElementById('roles-error');
  const saveBtn = document.getElementById('roles-save-btn');

  errorBox.classList.add('d-none');
  container.innerHTML = `
    <div class="text-center text-muted py-3">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;
  saveBtn.disabled = true;

  state.editingUserId = userId;

  try {
    const user = await apiGet(`/users/${userId}`);
    state.selectedUser = user;

    const name = formatUserName(user) || user.email;
    label.textContent = `Пользователь: ${name}`;

    // Загружаем все роли (если ещё не загружены)
    if (!state.roles.length) {
      const roles = await apiGet('/rbac/roles');
      state.roles = Array.isArray(roles) ? roles : [];
    }

    const userRoles = new Set(user.roles ?? []);

    container.innerHTML = state.roles
      .map(
        (r) => `
      <div class="form-check mb-2">
        <input type="checkbox" class="form-check-input role-checkbox"
               id="role-${r.id}" value="${escapeHtml(r.name)}"
               ${userRoles.has(r.name) ? 'checked' : ''}>
        <label class="form-check-label" for="role-${r.id}">
          <strong>${escapeHtml(r.displayName)}</strong>
          <code class="ms-2 small text-muted">${escapeHtml(r.name)}</code>
          ${
            r.isSystem
              ? '<span class="badge text-bg-info ms-1" style="font-size:9px;">системная</span>'
              : ''
          }
          ${
            r.description
              ? `<div class="text-muted small">${escapeHtml(r.description)}</div>`
              : ''
          }
        </label>
      </div>
    `,
      )
      .join('');

    saveBtn.disabled = false;
    state.modals.roles.show();
  } catch (e) {
    label.textContent = '';
    container.innerHTML = `
      <div class="alert alert-danger mb-0">${escapeHtml(e.message)}</div>
    `;
    toast(e.message || 'Не удалось загрузить роли', 'error');
  }
}

async function onSaveRoles() {
  const errorBox = document.getElementById('roles-error');
  errorBox.classList.add('d-none');

  const userId = state.editingUserId;
  if (!userId) return;

  const checkedRoles = Array.from(
    document.querySelectorAll('.role-checkbox:checked'),
  ).map((cb) => cb.value);

  const user = state.selectedUser;
  const currentRoles = new Set(user?.roles ?? []);

  // Определяем, какие роли добавить, какие убрать
  const toAssign = checkedRoles.filter((r) => !currentRoles.has(r));
  const toRevoke = Array.from(currentRoles).filter(
    (r) => !checkedRoles.includes(r),
  );

  if (!toAssign.length && !toRevoke.length) {
    state.modals.roles.hide();
    return;
  }

  try {
    // Добавляем роли
    for (const roleName of toAssign) {
      await apiPost(`/rbac/users/${userId}/roles`, { roleName });
    }

    // Убираем роли
    for (const roleName of toRevoke) {
      await apiDelete(`/rbac/users/${userId}/roles/${roleName}`);
    }

    toast('Роли обновлены', 'success');
    state.modals.roles.hide();
    await loadUsers();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось сохранить роли';
    errorBox.classList.remove('d-none');
  }
}

// ============================================================
// Управление подразделениями пользователя
// ============================================================

async function openUnitsModal(userId) {
  const label = document.getElementById('units-user-label');
  const listContainer = document.getElementById('units-list-container');
  const unitSelect = document.getElementById('unit-select');
  const roleSelect = document.getElementById('unit-role-select');
  const errorBox = document.getElementById('units-error');
  const addBtn = document.getElementById('unit-add-btn');

  errorBox.classList.add('d-none');
  state.editingUserId = userId;

  try {
    // Загружаем пользователя
    const user = await apiGet(`/users/${userId}`);
    state.selectedUser = user;
    const name = formatUserName(user) || user.email;
    label.textContent = `Пользователь: ${name}`;

    // Загружаем справочники (типы, роли) — если ещё не загружены
    if (!state.units.length) {
      await loadUnitsForSelect();
    }
    if (!state.memberRoles?.length) {
      state.memberRoles = await apiGet('/organizations/member-roles');
    }

    // Заполняем селект подразделений
    unitSelect.innerHTML = `
      <option value="">— Выберите —</option>
      ${state.units
        .map(
          (u) =>
            `<option value="${u.id}">${'— '.repeat(u.level ?? 0)}${escapeHtml(u.displayName)}</option>`,
        )
        .join('')}
    `;

    // Заполняем селект ролей
    roleSelect.innerHTML = state.memberRoles
      .filter((r) => r.isActive)
      .map(
        (r) =>
          `<option value="${r.id}">${escapeHtml(r.displayName)}</option>`,
      )
      .join('');

    // По умолчанию — «Сотрудник»
    const memberRole = state.memberRoles.find((r) => r.name === 'member');
    if (memberRole) roleSelect.value = memberRole.id;

    // Обработчик кнопки «Добавить»
    addBtn.onclick = () => onAddUnitMember(userId);

    // Загружаем и рендерим текущие подразделения
    await loadUserUnits(userId);

    state.modals.units.show();
  } catch (e) {
    label.textContent = '';
    listContainer.innerHTML = `
      <div class="alert alert-danger mb-0">${escapeHtml(e.message)}</div>
    `;
    toast(e.message || 'Не удалось загрузить подразделения', 'error');
  }
}

/**
 * Загружает все узлы всех компаний в state.units (для селекта).
 */
async function loadUnitsForSelect() {
  const companies = await apiGet('/organizations/companies');
  const allUnits = [];

  for (const c of companies) {
    try {
      const tree = await apiGet(`/organizations/companies/${c.id}/tree`);
      collectUnitsWithCompany(tree, allUnits, c);
    } catch {
      // пропускаем
    }
  }

  state.units = allUnits;
}

function collectUnitsWithCompany(node, result, company) {
  if (!node) return;
  result.push({
    id: node.id,
    displayName: node.displayName,
    level: node.level ?? 0,
    companyName: company.displayName,
  });
  for (const child of node.children || []) {
    collectUnitsWithCompany(child, result, company);
  }
}

/**
 * Загружает текущие подразделения пользователя.
 */
async function loadUserUnits(userId) {
  const container = document.getElementById('units-list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-3">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;

  try {
    // Используем существующий эндпоинт /organizations/my с query-параметром userId
    // (если нет — нужно расширить контроллер; см. примечание ниже)
    const units = await apiGet(`/organizations/users/${userId}/units`);
    renderUserUnits(units);
  } catch (e) {
    // Fallback: если эндпоинт не поддерживает userId, попробуем другой способ
    container.innerHTML = `
      <div class="text-muted small">Не удалось загрузить подразделения</div>
    `;
  }
}

function renderUserUnits(units) {
  const container = document.getElementById('units-list-container');

  if (!units.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-3 small">
        Пользователь не назначен ни в одно подразделение
      </div>
    `;
    return;
  }

  container.innerHTML = units
    .map(
      (item) => `
    <div class="d-flex align-items-center border-bottom py-2">
      <div class="me-2 text-primary">
        <i class="bi ${getUnitIcon(item.unit.type?.name)}"></i>
      </div>
      <div class="flex-grow-1 min-width-0">
        <div class="small fw-medium text-truncate">
          ${escapeHtml(item.unit.displayName)}
        </div>
        <div class="text-muted" style="font-size:11px;">
          ${escapeHtml(item.unit.type?.displayName ?? 'Подразделение')}
          ${item.unit.company && item.unit.company.id !== item.unit.id
            ? ' · ' + escapeHtml(item.unit.company.displayName)
            : ''}
        </div>
      </div>
      <span class="badge text-bg-primary me-2">
        ${escapeHtml(item.role.displayName)}
      </span>
      <button type="button" class="btn btn-sm btn-outline-danger"
              data-remove-unit="${item.unit.id}"
              title="Снять с подразделения">
        <i class="bi bi-x-lg"></i>
      </button>
    </div>
  `,
    )
    .join('');

  // Обработчики удаления
  container.querySelectorAll('[data-remove-unit]').forEach((btn) => {
    btn.addEventListener('click', () =>
      onRemoveUnitMember(btn.dataset.removeUnit),
    );
  });
}

function getUnitIcon(typeName) {
  switch (typeName) {
    case 'company':
      return 'bi-building';
    case 'department':
      return 'bi-diagram-2';
    case 'division':
      return 'bi-diagram-3';
    case 'departmental':
      return 'bi-folder2';
    case 'team':
      return 'bi-people';
    default:
      return 'bi-folder';
  }
}

async function onAddUnitMember(userId) {
  const unitId = document.getElementById('unit-select').value;
  const roleId = document.getElementById('unit-role-select').value;
  const errorBox = document.getElementById('units-error');
  const addBtn = document.getElementById('unit-add-btn');

  errorBox.classList.add('d-none');

  if (!unitId || !roleId) {
    errorBox.textContent = 'Выберите подразделение и роль';
    errorBox.classList.remove('d-none');
    return;
  }

  addBtn.disabled = true;

  try {
    await apiPost(`/organizations/units/${unitId}/members`, {
      userId,
      roleId,
    });
    toast('Пользователь назначен', 'success');
    await loadUserUnits(userId);
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось добавить';
    errorBox.classList.remove('d-none');
  } finally {
    addBtn.disabled = false;
  }
}

async function onRemoveUnitMember(unitId) {
  const userId = state.editingUserId;
  if (!userId) return;

  const ok = await confirmDialog({
    title: 'Снять с подразделения',
    message: 'Убрать пользователя из этого подразделения?',
    confirmText: 'Убрать',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/organizations/units/${unitId}/members/${userId}`);
    toast('Пользователь снят с подразделения', 'success');
    await loadUserUnits(userId);
  } catch (e) {
    toast(e.message || 'Не удалось снять', 'error');
  }
}

// ============================================================
// Удаление пользователя
// ============================================================

async function onDeleteUser(userId) {
  const user = state.users.find((u) => u.id === userId);
  if (!user) return;

  const name = formatUserName(user) || user.email;

  const ok = await confirmDialog({
    title: 'Удаление пользователя',
    message: `Удалить пользователя «${name}»? Это действие необратимо. Если у него есть объявления, сообщения на форуме или в чате — удаление будет запрещено.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/users/${userId}`);
    toast('Пользователь удалён', 'success');
    await loadUsers();
  } catch (e) {
    // P2003 (FK constraint) → сервер вернёт 403 или 409 с понятным сообщением
    toast(e.message || 'Не удалось удалить пользователя', 'error');
  }
}
