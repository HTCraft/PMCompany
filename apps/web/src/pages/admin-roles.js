import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import { escapeHtml } from '../lib/format.js';

// ============================================================
// Состояние
// ============================================================

const state = {
  roles: [],
  permissionsList: [],

  // Выбранная роль (для редактирования и управления правами)
  editingName: null,

  // Текущее состояние прав выбранной роли
  currentRolePermissionNames: new Set(),

  // Права текущего пользователя
  permissions: [],

  modals: {
    edit: null,
    permissions: null,
  },
};

// ============================================================
// Инициализация
// ============================================================

(async function init() {
  try {
    const user = await requirePermission('rbac.role.view');
    state.permissions = user.permissions ?? [];

    renderLayout({
      title: 'Роли',
      activeMenu: 'roles',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModals();

    await loadRoles();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка страницы
// ============================================================

function renderShell() {
  const canCreate = hasPermission('rbac.role.create');

  return `
    <div class="card">
      <div class="card-header">
        <div class="row g-2 align-items-center">
          <div class="col-md-6">
            <h5 class="mb-0">Роли</h5>
            <div class="text-muted small">Управление ролями и назначенными правами</div>
          </div>
          <div class="col-md-6 text-end">
            ${
              canCreate
                ? `
              <button type="button" class="btn btn-primary btn-sm" id="create-role-btn">
                <i class="bi bi-plus-lg me-1"></i> Создать роль
              </button>
            `
                : ''
            }
          </div>
        </div>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>
    </div>

    ${renderEditModal()}
    ${renderPermissionsModal()}
  `;
}

function renderEditModal() {
  return `
    <div class="modal fade" id="edit-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="edit-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="edit-modal-title">Создание роли</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3" id="edit-name-wrapper">
                <label for="edit-name" class="form-label">
                  Машинное имя <span class="text-danger">*</span>
                </label>
                <input type="text" id="edit-name" class="form-control"
                       pattern="[a-z0-9._-]+" maxlength="50" required />
                <div class="form-text">
                  Только строчные латинские, цифры, точка, дефис, подчёркивание
                </div>
              </div>

              <div class="mb-3">
                <label for="edit-displayName" class="form-label">
                  Отображаемое имя <span class="text-danger">*</span>
                </label>
                <input type="text" id="edit-displayName" class="form-control"
                       maxlength="100" required />
              </div>

              <div class="mb-3">
                <label for="edit-description" class="form-label">Описание</label>
                <textarea id="edit-description" class="form-control" rows="2"
                          maxlength="500"></textarea>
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

function renderPermissionsModal() {
  return `
    <div class="modal fade" id="permissions-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <form id="permissions-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">
                Права роли: <span id="permissions-role-name"></span>
              </h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-2">
                <input type="search" class="form-control form-control-sm"
                       id="permissions-search" placeholder="Поиск права..." />
              </div>
              <div id="permissions-list-container"
                   style="max-height: 60vh; overflow-y: auto;">
                <div class="text-center text-muted py-3">
                  <div class="spinner-border spinner-border-sm" role="status"></div>
                </div>
              </div>
              <div id="permissions-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="permissions-save-btn" class="btn btn-primary">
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
// Утилиты
// ============================================================

function hasPermission(permission) {
  return state.permissions.includes(permission);
}

function bindToolbar() {
  const createBtn = document.getElementById('create-role-btn');
  if (createBtn) {
    createBtn.addEventListener('click', () => openEditModal(null));
  }

  const editForm = document.getElementById('edit-form');
  const editSaveBtn = document.getElementById('edit-save-btn');
  editForm.addEventListener(
    'submit',
    withLoading(editSaveBtn, async (e) => {
      e.preventDefault();
      await onSaveEdit();
    }),
  );

  const permissionsForm = document.getElementById('permissions-form');
  const permissionsSaveBtn = document.getElementById('permissions-save-btn');
  permissionsForm.addEventListener(
    'submit',
    withLoading(permissionsSaveBtn, async (e) => {
      e.preventDefault();
      await onSavePermissions();
    }),
  );

  const permSearch = document.getElementById('permissions-search');
  permSearch.addEventListener('input', renderPermissionsList);
}

function initModals() {
  state.modals.edit = new Modal(document.getElementById('edit-modal'));
  state.modals.permissions = new Modal(
    document.getElementById('permissions-modal'),
  );
}

// ============================================================
// Загрузка
// ============================================================

async function loadRoles() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    const roles = await apiGet('/rbac/roles');
    state.roles = Array.isArray(roles) ? roles : [];
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

// ============================================================
// Рендер списка
// ============================================================

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.roles.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-shield fs-1"></i>
        <p class="mt-2">Роли не найдены</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th>Роль</th>
            <th>Права</th>
            <th>Пользователей</th>
            <th>Тип</th>
            <th class="text-end">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${state.roles.map(renderRow).join('')}
        </tbody>
      </table>
    </div>
  `;

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAction(btn.dataset.action, btn.dataset.name);
    });
  });

  initDropdowns(container);
}

function renderRow(r) {
  const permNames = (r.permissions ?? [])
    .map((rp) => rp?.permission?.name ?? rp?.name)
    .filter(Boolean);

  const permCount = permNames.length;
  const preview = permNames
    .slice(0, 3)
    .map((n) => `<code class="small">${escapeHtml(n)}</code>`)
    .join(', ');
  const more = permCount > 3 ? ` +${permCount - 3}` : '';

  const usersCount = r._count?.users ?? 0;

  return `
    <tr data-role-name="${escapeHtml(r.name)}">
      <td>
        <div class="fw-medium">${escapeHtml(r.displayName)}</div>
        <code class="small text-muted">${escapeHtml(r.name)}</code>
        ${
          r.description
            ? `<div class="text-muted small mt-1">${escapeHtml(r.description)}</div>`
            : ''
        }
      </td>
      <td>
        ${
          permCount
            ? `<div class="small">${preview}${more}</div>`
            : '<span class="text-muted small">нет</span>'
        }
      </td>
      <td>
        <span class="badge text-bg-secondary">${usersCount}</span>
      </td>
      <td>
        ${
          r.isSystem
            ? '<span class="badge text-bg-info">системная</span>'
            : '<span class="badge text-bg-light">пользовательская</span>'
        }
      </td>
      <td class="text-end">
        <div class="dropdown">
          <button type="button" class="btn btn-sm btn-outline-secondary"
                  data-bs-toggle="dropdown" data-bs-strategy="fixed">
            <i class="bi bi-three-dots-vertical"></i>
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            ${
              hasPermission('rbac.role.update')
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="permissions" data-name="${escapeHtml(r.name)}">
                  <i class="bi bi-key me-2"></i> Права
                </button>
              </li>
              <li>
                <button type="button" class="dropdown-item"
                        data-action="edit" data-name="${escapeHtml(r.name)}">
                  <i class="bi bi-pencil me-2"></i> Редактировать
                </button>
              </li>
            `
                : ''
            }
            ${
              hasPermission('rbac.role.delete') && !r.isSystem
                ? `
              <li><hr class="dropdown-divider"></li>
              <li>
                <button type="button" class="dropdown-item text-danger"
                        data-action="delete" data-name="${escapeHtml(r.name)}">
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

// ============================================================
// Действия
// ============================================================

async function handleAction(action, name) {
  switch (action) {
    case 'edit':
      openEditModal(name);
      break;
    case 'permissions':
      await openPermissionsModal(name);
      break;
    case 'delete':
      await onDeleteRole(name);
      break;
  }
}

// ============================================================
// Создание / редактирование
// ============================================================

function openEditModal(name) {
  state.editingName = name;
  const errorBox = document.getElementById('edit-error');
  errorBox.classList.add('d-none');

  const title = document.getElementById('edit-modal-title');
  const nameWrapper = document.getElementById('edit-name-wrapper');
  const nameInput = document.getElementById('edit-name');

  if (name) {
    const role = state.roles.find((r) => r.name === name);
    if (!role) return;

    title.textContent = 'Редактирование роли';
    nameWrapper.style.display = 'none';
    nameInput.value = role.name;
    document.getElementById('edit-displayName').value = role.displayName ?? '';
    document.getElementById('edit-description').value = role.description ?? '';
  } else {
    title.textContent = 'Создание роли';
    nameWrapper.style.display = '';
    nameInput.value = '';
    nameInput.disabled = false;
    document.getElementById('edit-displayName').value = '';
    document.getElementById('edit-description').value = '';
  }

  state.modals.edit.show();
}

async function onSaveEdit() {
  const errorBox = document.getElementById('edit-error');
  errorBox.classList.add('d-none');

  const displayName = document.getElementById('edit-displayName').value.trim();
  const description = document.getElementById('edit-description').value.trim();

  if (!displayName) {
    errorBox.textContent = 'Отображаемое имя обязательно';
    errorBox.classList.remove('d-none');
    return;
  }

  try {
    if (state.editingName) {
      await apiPatch(`/rbac/roles/${state.editingName}`, {
        displayName,
        description: description || undefined,
      });
      toast('Роль обновлена', 'success');
    } else {
      const name = document.getElementById('edit-name').value.trim();
      if (!name) {
        errorBox.textContent = 'Машинное имя обязательно';
        errorBox.classList.remove('d-none');
        return;
      }
      if (!/^[a-z0-9._-]+$/.test(name)) {
        errorBox.textContent =
          'Машинное имя может содержать только строчные латинские буквы, цифры, точку, дефис, подчёркивание';
        errorBox.classList.remove('d-none');
        return;
      }
      await apiPost('/rbac/roles', {
        name,
        displayName,
        description: description || undefined,
      });
      toast('Роль создана', 'success');
    }

    state.modals.edit.hide();
    await loadRoles();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось сохранить';
    errorBox.classList.remove('d-none');
  }
}

// ============================================================
// Права роли
// ============================================================

async function openPermissionsModal(name) {
  const role = state.roles.find((r) => r.name === name);
  if (!role) return;

  state.editingName = name;
  state.currentRolePermissionNames = new Set(
    (role.permissions ?? [])
      .map((rp) => rp?.permission?.name ?? rp?.name)
      .filter(Boolean),
  );

  document.getElementById('permissions-role-name').textContent = role.displayName;

  const container = document.getElementById('permissions-list-container');
  const errorBox = document.getElementById('permissions-error');
  const saveBtn = document.getElementById('permissions-save-btn');

  errorBox.classList.add('d-none');
  container.innerHTML = `
    <div class="text-center text-muted py-3">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;
  saveBtn.disabled = true;

  try {
    if (!state.permissionsList.length) {
      const perms = await apiGet('/rbac/permissions');
      state.permissionsList = Array.isArray(perms) ? perms : [];
    }

    document.getElementById('permissions-search').value = '';
    renderPermissionsList();

    saveBtn.disabled = false;
    state.modals.permissions.show();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger mb-0">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderPermissionsList() {
  const container = document.getElementById('permissions-list-container');
  const query = (document.getElementById('permissions-search')?.value ?? '')
    .trim()
    .toLowerCase();

  const current = state.currentRolePermissionNames;

  // Группируем по префиксу (rbac.*, users.*, ...)
  const grouped = new Map();
  for (const p of state.permissionsList) {
    if (
      query &&
      !p.name.toLowerCase().includes(query) &&
      !(p.displayName ?? '').toLowerCase().includes(query)
    ) {
      continue;
    }
    const prefix = p.name.split('.')[0];
    if (!grouped.has(prefix)) grouped.set(prefix, []);
    grouped.get(prefix).push(p);
  }

  if (!grouped.size) {
    container.innerHTML = `
      <div class="text-center text-muted py-3 small">Ничего не найдено</div>
    `;
    return;
  }

  container.innerHTML = Array.from(grouped.entries())
    .map(
      ([prefix, perms]) => `
      <div class="mb-3">
        <h6 class="text-muted small text-uppercase mb-2">${escapeHtml(prefix)}</h6>
        ${perms
          .map(
            (p) => `
          <div class="form-check mb-1">
            <input type="checkbox" class="form-check-input permission-checkbox"
                   id="perm-${escapeHtml(p.name)}"
                   value="${escapeHtml(p.name)}"
                   ${current.has(p.name) ? 'checked' : ''}>
            <label class="form-check-label small" for="perm-${escapeHtml(p.name)}">
              <strong>${escapeHtml(p.displayName ?? p.name)}</strong>
              <code class="ms-2 text-muted">${escapeHtml(p.name)}</code>
              ${
                p.description
                  ? `<div class="text-muted">${escapeHtml(p.description)}</div>`
                  : ''
              }
            </label>
          </div>
        `,
          )
          .join('')}
      </div>
    `,
    )
    .join('');
}

async function onSavePermissions() {
  const errorBox = document.getElementById('permissions-error');
  errorBox.classList.add('d-none');

  const roleName = state.editingName;
  if (!roleName) return;

  const checked = Array.from(
    document.querySelectorAll('.permission-checkbox:checked'),
  ).map((cb) => cb.value);

  try {
    await apiPatch(`/rbac/roles/${roleName}/permissions`, {
      permissionNames: checked,
    });
    toast('Права обновлены', 'success');
    state.modals.permissions.hide();
    await loadRoles();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось сохранить права';
    errorBox.classList.remove('d-none');
  }
}

// ============================================================
// Удаление
// ============================================================

async function onDeleteRole(name) {
  const role = state.roles.find((r) => r.name === name);
  if (!role) return;

  const ok = await confirmDialog({
    title: 'Удаление роли',
    message: `Удалить роль «${role.displayName}»? Если она назначена пользователям — удаление будет запрещено.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/rbac/roles/${name}`);
    toast('Роль удалена', 'success');
    await loadRoles();
  } catch (e) {
    toast(e.message || 'Не удалось удалить роль', 'error');
  }
}
