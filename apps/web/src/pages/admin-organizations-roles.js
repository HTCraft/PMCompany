import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import { escapeHtml } from '../lib/format.js';

const state = {
  roles: [],
  editingId: null,
  modal: null,
};

(async function init() {
  try {
    await requirePermission('organizations.roles.manage');

    renderLayout({
      title: 'Роли в подразделениях',
      activeMenu: 'organizations',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModal();
    await loadRoles();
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
        <li class="breadcrumb-item"><a href="/admin/organizations.html">Оргструктура</a></li>
        <li class="breadcrumb-item active">Роли в подразделениях</li>
      </ol>
    </nav>

    <div class="card">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h5 class="card-title mb-0">
          <i class="bi bi-person-badge me-2"></i> Роли в подразделениях
        </h5>
        <button type="button" id="create-btn" class="btn btn-primary btn-sm">
          <i class="bi bi-plus-lg me-1"></i> Новая роль
        </button>
      </div>

      <div class="card-body p-0" id="list-container">
        <div class="text-center text-muted py-5">
          <div class="spinner-border" role="status"></div>
        </div>
      </div>
    </div>

    <!-- Модалка -->
    <div class="modal fade" id="role-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="role-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="modal-title">Роль в подразделении</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="field-displayName" class="form-label">
                  Название <span class="text-danger">*</span>
                </label>
                <input type="text" id="field-displayName" class="form-control"
                       maxlength="100" required />
              </div>

              <div class="mb-3">
                <label for="field-name" class="form-label">
                  Имя (латиница) <span class="text-danger">*</span>
                </label>
                <input type="text" id="field-name" class="form-control"
                       maxlength="50" required
                       pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <div class="form-text">
                  Только строчные латинские буквы, цифры и дефисы.
                  Например: <code>manager</code>, <code>deputy</code>.
                </div>
              </div>

              <div class="mb-3">
                <label for="field-description" class="form-label">Описание</label>
                <textarea id="field-description" class="form-control"
                          rows="2" maxlength="500"></textarea>
              </div>

              <div class="mb-3">
                <label for="field-position" class="form-label">Позиция</label>
                <input type="number" id="field-position" class="form-control"
                       min="0" value="0" />
                <div class="form-text">
                  Влияет на порядок отображения в списках сотрудников.
                </div>
              </div>

              <div class="form-check form-switch">
                <input type="checkbox" class="form-check-input"
                       id="field-isActive" checked />
                <label class="form-check-label" for="field-isActive">
                  Активна
                </label>
              </div>

              <div id="form-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="save-btn" class="btn btn-primary">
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
// Загрузка и рендер
// ============================================================

async function loadRoles() {
  const container = document.getElementById('list-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border" role="status"></div>
    </div>
  `;

  try {
    state.roles = await apiGet('/organizations/member-roles?includeInactive=true');
    renderList();
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderList() {
  const container = document.getElementById('list-container');

  if (!state.roles.length) {
    container.innerHTML = `
      <div class="text-center text-muted py-5">
        <i class="bi bi-inbox fs-1"></i>
        <p class="mt-2">Ролей пока нет</p>
      </div>
    `;
    return;
  }

  container.innerHTML = `
    <table class="table table-hover align-middle mb-0">
      <thead>
        <tr>
          <th style="width: 80px;">Позиция</th>
          <th>Название</th>
          <th>Имя</th>
          <th>Назначено</th>
          <th>Статус</th>
          <th class="text-end">Действия</th>
        </tr>
      </thead>
      <tbody>
        ${state.roles.map(renderRow).join('')}
      </tbody>
    </table>
  `;

  container.querySelectorAll('[data-action="edit"]').forEach((btn) => {
    btn.addEventListener('click', () => openModal(btn.dataset.id));
  });
  container.querySelectorAll('[data-action="delete"]').forEach((btn) => {
    btn.addEventListener('click', () => onDelete(btn.dataset.id));
  });
}

function renderRow(r) {
  const membersCount = r._count?.members ?? 0;

  const statusBadge = r.isActive
    ? '<span class="badge text-bg-success">Активна</span>'
    : '<span class="badge text-bg-secondary">Отключена</span>';

  const systemBadge = r.isSystem
    ? '<span class="badge text-bg-info ms-1" style="font-size:10px;">системная</span>'
    : '';

  return `
    <tr>
      <td><span class="badge text-bg-light">${r.position}</span></td>
      <td>
        <div class="fw-medium">
          ${escapeHtml(r.displayName)} ${systemBadge}
        </div>
        ${
          r.description
            ? `<div class="text-muted small">${escapeHtml(truncate(r.description, 80))}</div>`
            : ''
        }
      </td>
      <td><code>${escapeHtml(r.name)}</code></td>
      <td>
        ${
          membersCount > 0
            ? `<span class="text-muted">${membersCount}</span>`
            : '<span class="text-muted">—</span>'
        }
      </td>
      <td>${statusBadge}</td>
      <td class="text-end">
        <button type="button" class="btn btn-sm btn-outline-secondary"
                data-action="edit" data-id="${r.id}" title="Редактировать">
          <i class="bi bi-pencil"></i>
        </button>
        <button type="button" class="btn btn-sm btn-outline-danger"
                data-action="delete" data-id="${r.id}"
                title="Удалить"
                ${r.isSystem || membersCount > 0 ? 'disabled' : ''}>
          <i class="bi bi-trash"></i>
        </button>
      </td>
    </tr>
  `;
}

// ============================================================
// Модалка
// ============================================================

function bindToolbar() {
  document.getElementById('create-btn').addEventListener('click', () => openModal(null));

  const form = document.getElementById('role-form');
  const saveBtn = document.getElementById('save-btn');
  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (e) => {
      e.preventDefault();
      await onSave();
    }),
  );
}

function initModal() {
  state.modal = new Modal(document.getElementById('role-modal'));
}

function openModal(id) {
  state.editingId = id;

  const titleEl = document.getElementById('modal-title');
  const displayNameInput = document.getElementById('field-displayName');
  const nameInput = document.getElementById('field-name');
  const descInput = document.getElementById('field-description');
  const posInput = document.getElementById('field-position');
  const activeInput = document.getElementById('field-isActive');
  const errorBox = document.getElementById('form-error');

  errorBox.classList.add('d-none');

  if (id) {
    const r = state.roles.find((x) => x.id === id);
    if (!r) return;

    titleEl.textContent = 'Редактирование роли';
    displayNameInput.value = r.displayName;
    nameInput.value = r.name;
    nameInput.disabled = true;
    descInput.value = r.description ?? '';
    posInput.value = r.position;
    activeInput.checked = r.isActive;
  } else {
    titleEl.textContent = 'Новая роль';
    displayNameInput.value = '';
    nameInput.value = '';
    nameInput.disabled = false;
    descInput.value = '';
    const maxPos = state.roles.reduce((max, x) => Math.max(max, x.position), 0);
    posInput.value = maxPos + 10;
    activeInput.checked = true;
  }

  state.modal.show();

  document.getElementById('role-modal').addEventListener(
    'shown.bs.modal',
    () => {
      displayNameInput.focus();
    },
    { once: true },
  );
}

async function onSave() {
  const errorBox = document.getElementById('form-error');
  errorBox.classList.add('d-none');

  const displayName = document.getElementById('field-displayName').value.trim();
  const name = document.getElementById('field-name').value.trim();
  const description = document.getElementById('field-description').value.trim();
  const position = parseInt(document.getElementById('field-position').value, 10);
  const isActive = document.getElementById('field-isActive').checked;

  if (!displayName) {
    return showModalError(errorBox, 'Заполните название');
  }

  if (!state.editingId) {
    if (!name) {
      return showModalError(errorBox, 'Заполните имя');
    }
    if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
      return showModalError(
        errorBox,
        'Имя может содержать только строчные латинские буквы, цифры и дефисы',
      );
    }
  }

  const payload = {
    displayName,
    description: description || undefined,
    position: isNaN(position) ? 0 : position,
    isActive,
  };

  if (!state.editingId) {
    payload.name = name;
  }

  try {
    if (state.editingId) {
      await apiPatch(`/organizations/member-roles/${state.editingId}`, payload);
      toast('Роль обновлена', 'success');
    } else {
      await apiPost('/organizations/member-roles', payload);
      toast('Роль создана', 'success');
    }
    state.modal.hide();
    await loadRoles();
  } catch (e) {
    showModalError(errorBox, e.message || 'Не удалось сохранить');
  }
}

function showModalError(box, message) {
  box.textContent = message;
  box.classList.remove('d-none');
}

// ============================================================
// Удаление
// ============================================================

async function onDelete(id) {
  const r = state.roles.find((x) => x.id === id);
  if (!r) return;

  if (r.isSystem) {
    toast('Системную роль нельзя удалить', 'error');
    return;
  }
  if (r._count?.members > 0) {
    toast(`Роль назначена ${r._count.members} пользователям`, 'error');
    return;
  }

  const ok = await confirmDialog({
    title: 'Удаление роли',
    message: `Удалить роль «${r.displayName}»?`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/organizations/member-roles/${id}`);
    toast('Роль удалена', 'success');
    await loadRoles();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}

// ============================================================
// Вспомогательные
// ============================================================

function truncate(str, n) {
  return str.length > n ? str.slice(0, n) + '…' : str;
}
