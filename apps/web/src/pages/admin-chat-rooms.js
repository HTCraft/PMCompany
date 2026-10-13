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
import { formatUserName, escapeHtml } from '../lib/format.js';
import { Modal } from 'bootstrap';

const state = {
  rooms: [],
  groups: [],
  editingId: null,
  modalInstance: null,
  membersModalInstance: null,
  membersRoomId: null,
  members: [],
  allUsers: [],
};

(async function init() {
  try {
    await requirePermission('chat.room.manage');

    // Загружаем группы для связи с комнатами
    try {
      state.groups = await apiGet('/rbac/groups');
    } catch {
      state.groups = [];
    }

    renderLayout({
      title: 'Комнаты чата',
      activeMenu: 'chat-rooms',
      contentHtml: renderShell(),
    });

    bindToolbar();
    await loadRooms();
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка
// ============================================================

function renderShell() {
  const groupOptions = state.groups
    .map(
      (g) =>
        `<option value="${escapeHtml(g.id)}">${escapeHtml(g.displayName)}</option>`,
    )
    .join('');

  return `
    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">Комнаты чата</h5>
        <button type="button" id="new-room-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новая комната
        </button>
      </div>
      <div class="card-body p-0">
        <div id="rooms-container">
          <div class="text-center text-muted py-5">
            <div class="spinner-border" role="status"></div>
          </div>
        </div>
      </div>
    </div>

    <!-- Модалка создания/редактирования комнаты -->
    <div class="modal fade" id="room-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="room-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="room-modal-title">Комната</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="modal-name" class="form-label">
                  Имя (латиница) <span class="text-danger">*</span>
                </label>
                <input type="text" id="modal-name" class="form-control"
                       maxlength="50" required
                       pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <div class="form-text">
                  Например: <code>general</code>, <code>support-team</code>.
                  Только строчные латинские буквы, цифры и дефисы.
                </div>
              </div>

              <div class="mb-3">
                <label for="modal-displayName" class="form-label">
                  Название <span class="text-danger">*</span>
                </label>
                <input type="text" id="modal-displayName" class="form-control"
                       maxlength="100" required />
              </div>

              <div class="mb-3">
                <label for="modal-description" class="form-label">Описание</label>
                <textarea id="modal-description" class="form-control"
                          rows="2" maxlength="500"></textarea>
              </div>

              <div class="mb-3">
                <label for="modal-groupId" class="form-label">
                  Привязать к группе (опционально)
                </label>
                <select id="modal-groupId" class="form-select">
                  <option value="">— Не привязана —</option>
                  ${groupOptions}
                </select>
                <div class="form-text">
                  Если выбрана группа, доступ к комнате получат все её участники.
                </div>
              </div>

              <div class="form-check form-switch">
                <input type="checkbox" class="form-check-input"
                       id="modal-isActive" checked />
                <label class="form-check-label" for="modal-isActive">
                  Активна
                </label>
              </div>

              <div id="modal-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary"
                      data-bs-dismiss="modal">Отмена</button>
              <button type="submit" id="modal-save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- Модалка управления участниками -->
    <div class="modal fade" id="members-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog modal-lg">
        <div class="modal-content">
          <div class="modal-header">
            <h5 class="modal-title" id="members-modal-title">Участники</h5>
            <button type="button" class="btn-close" data-bs-dismiss="modal"
                    aria-label="Закрыть"></button>
          </div>
          <div class="modal-body">
            <div class="row g-2 mb-3">
              <div class="col-8">
                <select id="add-member-select" class="form-select">
                  <option value="">— Выберите пользователя —</option>
                </select>
              </div>
              <div class="col-4">
                <button type="button" id="add-member-btn"
                        class="btn btn-primary w-100">
                  <i class="bi bi-person-plus me-1"></i> Добавить
                </button>
              </div>
            </div>
            <div id="members-list">
              <div class="text-center text-muted py-3">
                <div class="spinner-border spinner-border-sm" role="status"></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindToolbar() {
  const newBtn = document.getElementById('new-room-btn');
  newBtn.addEventListener('click', () => openModal(null));

  const form = document.getElementById('room-form');
  const saveBtn = document.getElementById('modal-save-btn');
  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );

  const addMemberBtn = document.getElementById('add-member-btn');
  addMemberBtn.addEventListener('click', onAddMember);
}

// ============================================================
// Список комнат
// ============================================================

async function loadRooms() {
  const container = document.getElementById('rooms-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.rooms = await apiGet('/chat/admin/rooms');
    renderTable();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderTable() {
  const container = document.getElementById('rooms-container');

  if (!state.rooms.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Комнат пока нет</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th>Название</th>
          <th>Имя</th>
          <th>Тип</th>
          <th>Группа</th>
          <th>Участников</th>
          <th>Сообщений</th>
          <th>Статус</th>
          <th class="text-end">Действия</th>
        </tr>
      </thead>
      <tbody>
        ${state.rooms.map(renderRow).join('')}
      </tbody>
    </table>
  `;

  container.querySelectorAll('[data-action]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      handleAction(btn.dataset.action, btn.dataset.id);
    });
  });

  initDropdowns(container);
}

function renderRow(room) {
  const statusBadge = room.isActive
    ? '<span class="badge text-bg-success">Активна</span>'
    : '<span class="badge text-bg-secondary">Неактивна</span>';

  return `
    <tr>
      <td>
        <div class="fw-medium">
          ${room.isSystem ? '<i class="bi bi-broadcast me-1 text-primary"></i>' : ''}
          ${escapeHtml(room.displayName)}
        </div>
        ${
          room.description
            ? `<div class="text-muted small">${escapeHtml(room.description)}</div>`
            : ''
        }
      </td>
      <td><code>${escapeHtml(room.name)}</code></td>
      <td><span class="badge text-bg-light">${room.type}</span></td>
      <td class="small">
        ${room.group ? escapeHtml(room.group.displayName) : '<span class="text-muted">—</span>'}
      </td>
      <td>${room._count?.members ?? 0}</td>
      <td>${room._count?.messages ?? 0}</td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <div class="dropdown">
          <button type="button" class="btn btn-sm btn-outline-secondary"
                  data-bs-toggle="dropdown" data-bs-strategy="fixed"
                  aria-expanded="false">
            <i class="bi bi-three-dots-vertical"></i>
          </button>
          <ul class="dropdown-menu dropdown-menu-end">
            <li>
              <button type="button" class="dropdown-item"
                      data-action="members" data-id="${room.id}">
                <i class="bi bi-people me-2"></i> Участники
              </button>
            </li>
            <li>
              <button type="button" class="dropdown-item"
                      data-action="edit" data-id="${room.id}">
                <i class="bi bi-pencil me-2"></i> Редактировать
              </button>
            </li>
            ${
              !room.isSystem
                ? `
              <li><hr class="dropdown-divider"></li>
              <li>
                <button type="button" class="dropdown-item text-danger"
                        data-action="delete" data-id="${room.id}">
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
// Модалка создания/редактирования
// ============================================================

function openModal(roomId) {
  state.editingId = roomId;

  const modalEl = document.getElementById('room-modal');
  if (!state.modalInstance) {
    state.modalInstance = new Modal(modalEl);
  }

  const titleEl = document.getElementById('room-modal-title');
  const nameInput = document.getElementById('modal-name');
  const displayNameInput = document.getElementById('modal-displayName');
  const descInput = document.getElementById('modal-description');
  const groupInput = document.getElementById('modal-groupId');
  const activeInput = document.getElementById('modal-isActive');
  const errorBox = document.getElementById('modal-error');

  errorBox.classList.add('d-none');
  errorBox.textContent = '';

  if (roomId) {
    const room = state.rooms.find((r) => r.id === roomId);
    titleEl.textContent = 'Редактирование комнаты';
    nameInput.value = room.name;
    displayNameInput.value = room.displayName;
    descInput.value = room.description ?? '';
    groupInput.value = room.groupId ?? '';
    activeInput.checked = room.isActive;
    // Системную комнату нельзя переименовать
    nameInput.disabled = room.isSystem;
  } else {
    titleEl.textContent = 'Новая комната';
    nameInput.value = '';
    nameInput.disabled = false;
    displayNameInput.value = '';
    descInput.value = '';
    groupInput.value = '';
    activeInput.checked = true;
  }

  state.modalInstance.show();

  modalEl.addEventListener(
    'shown.bs.modal',
    () => {
      if (!nameInput.disabled) nameInput.focus();
      else displayNameInput.focus();
    },
    { once: true },
  );
}

async function onSave() {
  const name = document.getElementById('modal-name').value.trim();
  const displayName = document.getElementById('modal-displayName').value.trim();
  const description = document.getElementById('modal-description').value.trim();
  const groupId = document.getElementById('modal-groupId').value || undefined;
  const isActive = document.getElementById('modal-isActive').checked;

  if (!displayName) {
    showModalError('Заполните название');
    return;
  }

  if (!state.editingId) {
    if (!name) {
      showModalError('Заполните имя комнаты');
      return;
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
      showModalError(
        'Имя может содержать только строчные латинские буквы, цифры и дефисы',
      );
      return;
    }
  }

  const payload = {
    displayName,
    description: description || undefined,
    groupId: groupId ?? null,
    isActive,
  };

  if (!state.editingId) {
    payload.name = name;
  }

  try {
    if (state.editingId) {
      await apiPatch(`/chat/admin/rooms/${state.editingId}`, payload);
      toast('Комната обновлена', 'success');
    } else {
      await apiPost('/chat/admin/rooms', payload);
      toast('Комната создана', 'success');
    }
    state.modalInstance.hide();
    await loadRooms();
  } catch (e) {
    showModalError(e.message || 'Не удалось сохранить');
  }
}

function showModalError(message) {
  const errorBox = document.getElementById('modal-error');
  errorBox.textContent = message;
  errorBox.classList.remove('d-none');
}

// ============================================================
// Участники
// ============================================================

async function openMembersModal(roomId) {
  state.membersRoomId = roomId;
  const room = state.rooms.find((r) => r.id === roomId);

  const modalEl = document.getElementById('members-modal');
  if (!state.membersModalInstance) {
    state.membersModalInstance = new Modal(modalEl);
  }

  document.getElementById('members-modal-title').textContent =
    `Участники: ${room.displayName}`;

  state.membersModalInstance.show();

  // Загружаем участников и всех пользователей
  await Promise.all([loadMembers(), loadAllUsers()]);
}

async function loadMembers() {
  const container = document.getElementById('members-list');
  container.innerHTML = `
    <div class="text-center text-muted py-3">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;

  try {
    state.members = await apiGet(
      `/chat/rooms/${state.membersRoomId}/members`,
    );
    renderMembers();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderMembers() {
  const container = document.getElementById('members-list');

  if (!state.members.length) {
    container.innerHTML = `
      <div class="text-muted small text-center py-3">
        Нет явных участников. Системные комнаты доступны всем.
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <div class="list-group">
      ${state.members
        .map(
          (m) => `
        <div class="list-group-item d-flex justify-content-between align-items-center">
          <div>
            <strong>${escapeHtml(formatUserName(m.user))}</strong>
            <span class="text-muted small ms-2">${escapeHtml(m.user.email)}</span>
            <span class="badge text-bg-light ms-2">${m.role}</span>
          </div>
          <button type="button" class="btn btn-sm btn-outline-danger"
                  data-remove-member="${m.userId}">
            <i class="bi bi-x-lg"></i>
          </button>
        </div>
      `,
        )
        .join('')}
    </div>
  `;

  container.querySelectorAll('[data-remove-member]').forEach((btn) => {
    btn.addEventListener('click', () =>
      onRemoveMember(btn.dataset.removeMember),
    );
  });
}

async function loadAllUsers() {
  try {
    const data = await apiGet('/users?limit=100');
    state.allUsers = data.items ?? [];
    renderAddMemberSelect();
  } catch {
    state.allUsers = [];
  }
}

function renderAddMemberSelect() {
  const select = document.getElementById('add-member-select');
  const existingIds = new Set(state.members.map((m) => m.userId));

  const options = state.allUsers
    .filter((u) => !existingIds.has(u.id))
    .map(
      (u) =>
        `<option value="${u.id}">${escapeHtml(formatUserName(u))} (${escapeHtml(u.email)})</option>`,
    )
    .join('');

  select.innerHTML = `<option value="">— Выберите пользователя —</option>${options}`;
}

async function onAddMember() {
  const select = document.getElementById('add-member-select');
  const userId = select.value;
  if (!userId) return;

  try {
    await apiPost(`/chat/admin/rooms/${state.membersRoomId}/members`, {
      userId,
      role: 'MEMBER',
    });
    toast('Участник добавлен', 'success');
    await loadMembers();
    renderAddMemberSelect();
  } catch (e) {
    toast(e.message || 'Не удалось добавить', 'error');
  }
}

async function onRemoveMember(userId) {
  const ok = await confirmDialog({
    title: 'Удаление участника',
    message: 'Убрать пользователя из комнаты?',
    confirmText: 'Убрать',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(
      `/chat/admin/rooms/${state.membersRoomId}/members/${userId}`,
    );
    toast('Участник удалён', 'success');
    await loadMembers();
    renderAddMemberSelect();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Действия
// ============================================================

async function handleAction(action, id) {
  switch (action) {
    case 'edit':
      openModal(id);
      break;
    case 'members':
      await openMembersModal(id);
      break;
    case 'delete':
      await onDelete(id);
      break;
  }
}

async function onDelete(id) {
  const room = state.rooms.find((r) => r.id === id);
  if (!room) return;

  if (room.isSystem) {
    toast('Системную комнату нельзя удалить', 'error');
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление комнаты',
    message: `Удалить комнату "${room.displayName}"? Все сообщения будут удалены безвозвратно.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/chat/admin/rooms/${id}`);
    toast('Комната удалена', 'success');
    await loadRooms();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}
