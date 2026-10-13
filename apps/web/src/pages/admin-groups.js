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
import { formatUserName, escapeHtml } from '../lib/format.js';

// ============================================================
// Состояние
// ============================================================

const state = {
  groups: [],

  // Выбранная группа
  editingName: null,
  selectedGroup: null,

  // Кэш пользователей (для селекта добавления)
  users: [],

  // Права текущего пользователя
  permissions: [],

  modals: {
    edit: null,
    members: null,
  },
};

// ============================================================
// Инициализация
// ============================================================

(async function init() {
  try {
    const user = await requirePermission('rbac.group.view');
    state.permissions = user.permissions ?? [];

    renderLayout({
      title: 'Группы',
      activeMenu: 'groups',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModals();

    await loadGroups();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка страницы
// ============================================================

function renderShell() {
  const canCreate = hasPermission('rbac.group.create');

  return `
    <div class="card">
      <div class="card-header">
        <div class="row g-2 align-items-center">
          <div class="col-md-6">
            <h5 class="mb-0">Группы</h5>
            <div class="text-muted small">Группы пользователей (для чатов и уведомлений)</div>
          </div>
          <div class="col-md-6 text-end">
            ${
              canCreate
                ? `
              <button type="button" class="btn btn-primary btn-sm" id="create-group-btn">
                <i class="bi bi-plus-lg me-1"></i> Создать группу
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
    ${renderMembersModal()}
  `;
}

function renderEditModal() {
  return `
    <div class="modal fade" id="edit-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="edit-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="edit-modal-title">Создание группы</h5>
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

function renderMembersModal() {
  return `
    <div class="modal fade" id="members-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title">
              Участники группы: <span id="members-group-name"></span>
            </h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body">
            <div class="border rounded p-3 mb-3 bg-body-tertiary">
              <h6 class="mb-3">
                <i class="bi bi-person-plus me-2"></i> Добавить участника
              </h6>
              <div class="row g-2">
                <div class="col-md-6">
                  <label for="member-user-select" class="form-label small">
                    Пользователь
                  </label>
                  <select id="member-user-select" class="form-select form-select-sm">
                    <option value="">— Выберите —</option>
                  </select>
                </div>
                <div class="col-md-4">
                  <label for="member-role-select" class="form-label small">
                    Роль в группе
                  </label>
                  <select id="member-role-select" class="form-select form-select-sm">
                    <option value="MEMBER">Участник</option>
                    <option value="MODERATOR">Модератор</option>
                    <option value="OWNER">Владелец</option>
                  </select>
                </div>
                <div class="col-md-2 d-flex align-items-end">
                  <button type="button" id="member-add-btn"
                          class="btn btn-sm btn-primary w-100">
                    <i class="bi bi-plus-lg"></i>
                  </button>
                </div>
              </div>
            </div>

            <h6 class="mb-2">
              <i class="bi bi-people me-2"></i> Текущие участники
            </h6>
            <div id="members-list-container">
              <div class="text-center text-muted py-3">
                <div class="spinner-border spinner-border-sm" role="status"></div>
              </div>
            </div>

            <div id="members-error" class="alert alert-danger d-none mt-3 mb-0"></div>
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

// ============================================================
// Утилиты
// ============================================================

function hasPermission(permission) {
  return state.permissions.includes(permission);
}

function bindToolbar() {
  const createBtn = document.getElementById('create-group-btn');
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
}

function initModals() {
  state.modals.edit = new Modal(document.getElementById('edit-modal'));
  state.modals.members = new Modal(document.getElementById('members-modal'));
}

// ============================================================
// Загрузка
// ============================================================

async function loadGroups() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    const groups = await apiGet('/rbac/groups');
    state.groups = Array.isArray(groups) ? groups : [];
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

  if (!state.groups.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-people fs-1"></i>
        <p class="mt-2">Группы не найдены</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="table-responsive">
      <table class="table table-hover align-middle mb-0">
        <thead>
          <tr>
            <th>Группа</th>
            <th>Участников</th>
            <th>Тип</th>
            <th class="text-end">Действия</th>
          </tr>
        </thead>
        <tbody>
          ${state.groups.map(renderRow).join('')}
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

function renderRow(g) {
  const memberCount = g._count?.members ?? 0;

  return `
    <tr data-group-name="${escapeHtml(g.name)}">
      <td>
        <div class="fw-medium">${escapeHtml(g.displayName)}</div>
        <code class="small text-muted">${escapeHtml(g.name)}</code>
        ${
          g.description
            ? `<div class="text-muted small mt-1">${escapeHtml(g.description)}</div>`
            : ''
        }
      </td>
      <td>
        <span class="badge text-bg-secondary">${memberCount}</span>
      </td>
      <td>
        ${
          g.isSystem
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
              hasPermission('rbac.group.member.manage')
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="members" data-name="${escapeHtml(g.name)}">
                  <i class="bi bi-people me-2"></i> Участники
                </button>
              </li>
            `
                : ''
            }
            ${
              hasPermission('rbac.group.update')
                ? `
              <li>
                <button type="button" class="dropdown-item"
                        data-action="edit" data-name="${escapeHtml(g.name)}">
                  <i class="bi bi-pencil me-2"></i> Редактировать
                </button>
              </li>
            `
                : ''
            }
            ${
              hasPermission('rbac.group.delete') && !g.isSystem
                ? `
              <li><hr class="dropdown-divider"></li>
              <li>
                <button type="button" class="dropdown-item text-danger"
                        data-action="delete" data-name="${escapeHtml(g.name)}">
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
    case 'members':
      await openMembersModal(name);
      break;
    case 'delete':
      await onDeleteGroup(name);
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
    const group = state.groups.find((g) => g.name === name);
    if (!group) return;

    title.textContent = 'Редактирование группы';
    nameWrapper.style.display = 'none';
    nameInput.value = group.name;
    document.getElementById('edit-displayName').value = group.displayName ?? '';
    document.getElementById('edit-description').value = group.description ?? '';
  } else {
    title.textContent = 'Создание группы';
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
      await apiPatch(`/rbac/groups/${state.editingName}`, {
        displayName,
        description: description || undefined,
      });
      toast('Группа обновлена', 'success');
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
      await apiPost('/rbac/groups', {
        name,
        displayName,
        description: description || undefined,
      });
      toast('Группа создана', 'success');
    }

    state.modals.edit.hide();
    await loadGroups();
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось сохранить';
    errorBox.classList.remove('d-none');
  }
}

// ============================================================
// Участники группы
// ============================================================

async function openMembersModal(name) {
  state.editingName = name;

  const label = document.getElementById('members-group-name');
  const listContainer = document.getElementById('members-list-container');
  const userSelect = document.getElementById('member-user-select');
  const roleSelect = document.getElementById('member-role-select');
  const errorBox = document.getElementById('members-error');
  const addBtn = document.getElementById('member-add-btn');

  errorBox.classList.add('d-none');
  listContainer.innerHTML = `
    <div class="text-center text-muted py-3">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;
  addBtn.disabled = true;
  userSelect.disabled = true;
  roleSelect.disabled = true;

  try {
    // Загружаем группу с участниками
    const group = await apiGet(`/rbac/groups/${name}`);
    state.selectedGroup = group;

    label.textContent = group.displayName;

    // Загружаем пользователей (если ещё не загружены)
    if (!state.users.length) {
      try {
        const data = await apiGet('/users?limit=100');
        state.users = Array.isArray(data) ? data : (data.items ?? []);
      } catch {
        state.users = [];
      }
    }

    // Заполняем селект пользователей — исключаем уже добавленных
    const memberIds = new Set((group.members ?? []).map((m) => m.userId));
    userSelect.innerHTML = `
      <option value="">— Выберите —</option>
      ${state.users
        .filter((u) => !memberIds.has(u.id))
        .map(
          (u) =>
            `<option value="${u.id}">${escapeHtml(
              formatUserName(u) || u.email,
            )}</option>`,
        )
        .join('')}
    `;

    userSelect.disabled = false;
    roleSelect.disabled = false;
    addBtn.disabled = false;
    addBtn.onclick = () => onAddMember(name);

    renderMembers(group.members ?? []);
    state.modals.members.show();
  } catch (e) {
    listContainer.innerHTML = `
      <div class="alert alert-danger mb-0">${escapeHtml(e.message)}</div>
    `;
    toast(e.message || 'Не удалось загрузить группу', 'error');
  }
}

function renderMembers(members) {
  const container = document.getElementById('members-list-container');

  if (!members.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-3 small">
        В группе нет участников
      </div>
    `;
    return;
  }

  container.innerHTML = members
    .map((m) => {
      const user = m.user ?? {};
      const name = formatUserName(user) || user.email || m.userId;

      const roleBadge =
        m.role === 'OWNER'
          ? '<span class="badge text-bg-danger">Владелец</span>'
          : m.role === 'MODERATOR'
            ? '<span class="badge text-bg-warning">Модератор</span>'
            : '<span class="badge text-bg-secondary">Участник</span>';

      return `
        <div class="d-flex align-items-center border-bottom py-2">
          <div class="flex-grow-1 min-width-0">
            <div class="small fw-medium text-truncate">${escapeHtml(name)}</div>
            <div class="text-muted" style="font-size:11px;">
              ${escapeHtml(user.email ?? '')}
            </div>
          </div>
          <div class="me-2">${roleBadge}</div>
          <button type="button" class="btn btn-sm btn-outline-danger"
                  data-remove-member="${escapeHtml(m.userId)}"
                  title="Убрать из группы">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      `;
    })
    .join('');

  container.querySelectorAll('[data-remove-member]').forEach((btn) => {
    btn.addEventListener('click', () =>
      onRemoveMember(btn.dataset.removeMember),
    );
  });
}

async function onAddMember(groupName) {
  const userId = document.getElementById('member-user-select').value;
  const role = document.getElementById('member-role-select').value;
  const errorBox = document.getElementById('members-error');
  const addBtn = document.getElementById('member-add-btn');

  errorBox.classList.add('d-none');

  if (!userId) {
    errorBox.textContent = 'Выберите пользователя';
    errorBox.classList.remove('d-none');
    return;
  }

  addBtn.disabled = true;

  try {
    await apiPost(`/rbac/groups/${groupName}/members`, { userId, role });
    toast('Участник добавлен', 'success');
    await openMembersModal(groupName); // перезагрузить список
  } catch (e) {
    errorBox.textContent = e.message || 'Не удалось добавить участника';
    errorBox.classList.remove('d-none');
  } finally {
    addBtn.disabled = false;
  }
}

async function onRemoveMember(userId) {
  const groupName = state.editingName;
  if (!groupName) return;

  const ok = await confirmDialog({
    title: 'Убрать из группы',
    message: 'Убрать пользователя из этой группы?',
    confirmText: 'Убрать',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/rbac/groups/${groupName}/members/${userId}`);
    toast('Участник убран', 'success');
    await openMembersModal(groupName);
  } catch (e) {
    toast(e.message || 'Не удалось убрать участника', 'error');
  }
}

// ============================================================
// Удаление группы
// ============================================================

async function onDeleteGroup(name) {
  const group = state.groups.find((g) => g.name === name);
  if (!group) return;

  const ok = await confirmDialog({
    title: 'Удаление группы',
    message: `Удалить группу «${group.displayName}»? Если в ней есть участники — удаление будет запрещено.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/rbac/groups/${name}`);
    toast('Группа удалена', 'success');
    await loadGroups();
  } catch (e) {
    toast(e.message || 'Не удалось удалить группу', 'error');
  }
}
