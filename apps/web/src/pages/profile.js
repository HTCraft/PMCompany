import { apiGet, apiPatch, apiPost, apiDelete } from '../lib/api.js';
import { requireAuth } from '../lib/guard.js';
import { setCurrentUser, getCurrentUser } from '../lib/auth.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout } from '../lib/layout.js';
import { confirmDialog } from '../lib/confirm.js';
import { formatDate } from '../lib/format.js';
import { renderAvatar } from '../lib/avatar.js';
import { formatDateTime, formatRelative, formatUserName, escapeHtml} from '../lib/format.js';


(async function init() {
  try {
    await requireAuth(); // проверка, что пользователь аутентифицирован
    const me = await apiGet('/users/me'); // полный профиль с адресом
    setCurrentUser(me);

    // Загружаем подразделения пользователя
    let myUnits = [];
    try {
      myUnits = await apiGet('/organizations/my');
    } catch {
      myUnits = [];
    }

    const contentHtml = renderProfileContent(me, myUnits);
    renderLayout({
      title: 'Профиль',
      activeMenu: 'profile',
      contentHtml,
    });
    bindProfileForm();
    bindAddressForm();
    bindAvatarForm();
  } catch (e) {
    // requireAuth уже сделал редирект, здесь ничего не делаем
    console.error(e);
  }
})();

function renderProfileContent(user, myUnits = []) {
  return `
    <div class="row g-4">
      <div class="col-lg-8">
                <!-- АВАТАР -->
        <div class="card card-primary card-outline mb-4">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-person-circle me-2"></i> Аватар
            </h3>
          </div>
          <div class="card-body text-center">
            <div id="avatar-container" class="mb-3">
              ${renderAvatar(user, { size: 120, imageSize: 'large' })}
            </div>

            <input type="file" id="avatar-input" class="d-none"
                   accept="image/jpeg,image/png,image/webp" />

            <div class="d-grid gap-2 d-sm-flex justify-content-sm-center">
              <button type="button" id="avatar-upload-btn"
                      class="btn btn-primary btn-sm">
                <i class="bi bi-upload me-1"></i>
                ${user.avatarLarge ? 'Заменить' : 'Загрузить'}
              </button>
              ${
                user.avatarLarge
                  ? `
                <button type="button" id="avatar-delete-btn"
                        class="btn btn-outline-danger btn-sm">
                  <i class="bi bi-trash me-1"></i> Удалить
                </button>
              `
                  : ''
              }
            </div>

            <div class="form-text mt-2">
              JPG, PNG, WebP. До 2 МБ. Рекомендуется квадратное изображение.
            </div>

            <div id="avatar-progress" class="mt-2 d-none">
              <div class="spinner-border spinner-border-sm text-primary" role="status"></div>
              <span class="small text-muted ms-2">Обработка...</span>
            </div>
          </div>
        </div>
        <div class="card card-primary card-outline">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-person me-2"></i> Личные данные
            </h3>
          </div>
          <form id="profile-form" novalidate>
            <div class="card-body">
              <div class="row g-3">
                <div class="col-md-4">
                  <label for="firstName" class="form-label">Имя</label>
                  <input type="text" id="firstName" name="firstName"
                         class="form-control" maxlength="50"
                         value="${escapeHtml(user.firstName ?? '')}" />
                </div>
                <div class="col-md-4">
                  <label for="middleName" class="form-label">Отчество</label>
                  <input type="text" id="middleName" name="middleName"
                         class="form-control" maxlength="50"
                         value="${escapeHtml(user.middleName ?? '')}" />
                </div>
                <div class="col-md-4">
                  <label for="lastName" class="form-label">Фамилия</label>
                  <input type="text" id="lastName" name="lastName"
                         class="form-control" maxlength="50"
                         value="${escapeHtml(user.lastName ?? '')}" />
                </div>

                <div class="col-md-6">
                  <label for="phoneNumber" class="form-label">Телефон</label>
                  <input type="text" id="phoneNumber" name="phoneNumber"
                         class="form-control" maxlength="20"
                         placeholder="+7 999 123-45-67"
                         value="${escapeHtml(user.phoneNumber ?? '')}" />
                </div>
                <div class="col-md-6">
                  <label for="dateOfBirth" class="form-label">Дата рождения</label>
                  <input type="date" id="dateOfBirth" name="dateOfBirth"
                         class="form-control"
                         value="${formatDateForInput(user.dateOfBirth)}" />
                </div>

                <div class="col-12">
                  <label class="form-label">Email</label>
                  <input type="email" class="form-control"
                         value="${escapeHtml(user.email)}" disabled />
                  <div class="form-text">
                    Email изменить нельзя. Обратитесь к администратору.
                  </div>
                </div>
              </div>
            </div>
            <div class="card-footer">
              <button type="submit" id="save-profile-btn"
                      class="btn btn-primary">
                <i class="bi bi-check-lg me-1"></i> Сохранить
              </button>
            </div>
          </form>
        </div>

        <!-- НОВЫЙ БЛОК: Адрес -->
        <div class="card card-info card-outline mt-4">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-geo-alt me-2"></i> Адрес
            </h3>
          </div>
          <form id="address-form" novalidate>
            <div class="card-body">
              <div class="row g-3">
                <div class="col-md-6">
                  <label for="region" class="form-label">Регион</label>
                  <input type="text" id="region" name="region"
                         class="form-control" maxlength="100"
                         value="${escapeHtml(user.address?.region ?? '')}" />
                </div>
                <div class="col-md-6">
                  <label for="province" class="form-label">Область</label>
                  <input type="text" id="province" name="province"
                         class="form-control" maxlength="100"
                         value="${escapeHtml(user.address?.province ?? '')}" />
                </div>

                <div class="col-md-6">
                  <label for="locality" class="form-label">Населённый пункт</label>
                  <input type="text" id="locality" name="locality"
                         class="form-control" maxlength="150"
                         value="${escapeHtml(user.address?.locality ?? '')}" />
                </div>
                <div class="col-md-6">
                  <label for="street" class="form-label">Улица</label>
                  <input type="text" id="street" name="street"
                         class="form-control" maxlength="150"
                         value="${escapeHtml(user.address?.street ?? '')}" />
                </div>

                <div class="col-md-3">
                  <label for="house" class="form-label">Дом</label>
                  <input type="text" id="house" name="house"
                         class="form-control" maxlength="20"
                         value="${escapeHtml(user.address?.house ?? '')}" />
                </div>
                <div class="col-md-3">
                  <label for="building" class="form-label">Корпус</label>
                  <input type="text" id="building" name="building"
                         class="form-control" maxlength="20"
                         value="${escapeHtml(user.address?.building ?? '')}" />
                </div>
                <div class="col-md-3">
                  <label for="structure" class="form-label">Строение</label>
                  <input type="text" id="structure" name="structure"
                         class="form-control" maxlength="20"
                         value="${escapeHtml(user.address?.structure ?? '')}" />
                </div>
                <div class="col-md-3">
                  <label for="apartment" class="form-label">Квартира</label>
                  <input type="text" id="apartment" name="apartment"
                         class="form-control" maxlength="20"
                         value="${escapeHtml(user.address?.apartment ?? '')}" />
                </div>
              </div>
            </div>
            <div class="card-footer d-flex justify-content-between">
              <button type="button" id="clear-address-btn"
                      class="btn btn-outline-secondary">
                <i class="bi bi-x-lg me-1"></i> Очистить
              </button>
              <button type="submit" id="save-address-btn"
                      class="btn btn-info">
                <i class="bi bi-check-lg me-1"></i> Сохранить адрес
              </button>
            </div>
          </form>
        </div>
      </div>

      <div class="col-lg-4">
        <div class="card card-secondary card-outline">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-shield-check me-2"></i> Роли и права
            </h3>
          </div>
          <div class="card-body">
            <p class="mb-2"><strong>Роли:</strong></p>
            <p>
              ${
                user.roles?.length
                  ? user.roles
                      .map(
                        (r) =>
                          `<span class="badge text-bg-primary me-1">${escapeHtml(r)}</span>`,
                      )
                      .join('')
                  : '<span class="text-muted">нет</span>'
              }
            </p>
            <p class="mb-2"><strong>Права:</strong> ${user.permissions?.length ?? 0}</p>
            <details>
              <summary class="text-muted small">Показать список</summary>
              <ul class="list-unstyled small mt-2 mb-0" style="max-height: 300px; overflow-y: auto;">
                ${(user.permissions ?? [])
                  .map((p) => `<li><code>${escapeHtml(p)}</code></li>`)
                  .join('')}
              </ul>
            </details>
          </div>
        </div>

        <div class="card card-info card-outline mt-4">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-diagram-3 me-2"></i> Мои подразделения
            </h3>
          </div>
          <div class="card-body">
            ${renderMyUnits(myUnits)}
          </div>
        </div>

        <div class="card card-danger card-outline mt-4">
          <div class="card-header">
            <h3 class="card-title">
              <i class="bi bi-box-arrow-right me-2"></i> Сессии
            </h3>
          </div>
          <div class="card-body">
            <p class="text-muted small">
              Выход со всех устройств завершит все активные сессии, кроме текущей.
            </p>
            <button type="button" id="logout-all-btn" class="btn btn-outline-danger w-100">
              <i class="bi bi-shield-x me-1"></i> Выйти со всех устройств
            </button>
          </div>
        </div>
      </div>
    </div>
  `;
}

function bindProfileForm() {
  const form = document.getElementById('profile-form');
  const saveBtn = document.getElementById('save-profile-btn');

  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (event) => {
      event.preventDefault();

      const payload = {
        firstName: readValue('firstName'),
        middleName: readValue('middleName'),
        lastName: readValue('lastName'),
        phoneNumber: readValue('phoneNumber'),
        dateOfBirth: readValue('dateOfBirth') || undefined,
      };

      try {
        const updated = await apiPatch('/users/me', payload);
        setCurrentUser(updated);
        toast('Профиль сохранён', 'success');
      } catch (e) {
        toast(e.message || 'Не удалось сохранить профиль', 'error');
      }
    }),
  );

  const logoutAllBtn = document.getElementById('logout-all-btn');
  logoutAllBtn.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Завершение сессий',
      message: 'Завершить все сессии, кроме текущей?',
      confirmText: 'Завершить',
      variant: 'warning',
    });
    if (!ok) return;

    try {
      await apiPost('/auth/logout-all', {});
      toast('Все другие сессии завершены', 'success');
    } catch (e) {
      toast(e.message || 'Не удалось завершить сессии', 'error');
    }
  });
}

function readValue(id) {
  const el = document.getElementById(id);
  return el ? el.value.trim() : '';
}

function formatDateForInput(dateValue) {
  if (!dateValue) return '';
  // dateValue может прийти как ISO строка или Date
  const d = new Date(dateValue);
  if (isNaN(d.getTime())) return '';
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function bindAddressForm() {
  const form = document.getElementById('address-form');
  const saveBtn = document.getElementById('save-address-btn');
  const clearBtn = document.getElementById('clear-address-btn');

  form.addEventListener(
    'submit',
    withLoading(saveBtn, async (event) => {
      event.preventDefault();

      const payload = {
        region: readValue('region') || undefined,
        province: readValue('province') || undefined,
        locality: readValue('locality') || undefined,
        street: readValue('street') || undefined,
        house: readValue('house') || undefined,
        building: readValue('building') || undefined,
        structure: readValue('structure') || undefined,
        apartment: readValue('apartment') || undefined,
      };

      try {
        const updatedAddress = await apiPatch('/users/me/address', payload);

        // Обновим адрес в текущем пользователе
        const current = getCurrentUser();
        if (current) {
          setCurrentUser({ ...current, address: updatedAddress });
        }

        toast('Адрес сохранён', 'success');
      } catch (e) {
        toast(e.message || 'Не удалось сохранить адрес', 'error');
      }
    }),
  );

  clearBtn.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'Удаление адреса',
      message: 'Удалить адрес из профиля?',
      confirmText: 'Удалить',
      variant: 'danger',
    });
    if (!ok) return;

    try {
      await apiDelete('/users/me/address');

      const current = getCurrentUser();
      if (current) {
        setCurrentUser({ ...current, address: null });
      }

      // Очистим поля формы
      ['region', 'province', 'locality', 'street', 'house',
       'building', 'structure', 'apartment'].forEach((id) => {
        const el = document.getElementById(id);
        if (el) el.value = '';
      });

      toast('Адрес удалён', 'success');
    } catch (e) {
      toast(e.message || 'Не удалось удалить адрес', 'error');
    }
  });
}
// ============================================================
// Мои подразделения
// ============================================================

function renderMyUnits(units) {
  if (!units || units.length === 0) {
    return `
      <p class="text-muted small mb-0">
        Вы не назначены ни в одно подразделение.
      </p>
    `;
  }

  return `
    <div class="vstack gap-2">
      ${units.map(renderMyUnitItem).join('')}
    </div>
  `;
}

function renderMyUnitItem(item) {
  const unit = item.unit;
  const role = item.role;
  const company = unit.company;

  const icon = getUnitIcon(unit.type?.name);

  const companyLine =
    company && company.id !== unit.id
      ? `<div class="text-muted" style="font-size: 11px;">
           <i class="bi bi-building me-1"></i>${escapeHtml(company.displayName)}
         </div>`
      : '';

  return `
    <a href="/admin/organizations.html?unit=${unit.id}"
       class="d-flex align-items-start p-2 rounded text-decoration-none text-body border">
      <div class="me-2 text-primary" style="font-size: 1.2rem; line-height: 1;">
        <i class="bi ${icon}"></i>
      </div>
      <div class="flex-grow-1 min-width-0">
        <div class="small fw-medium text-truncate">
          ${escapeHtml(unit.displayName)}
        </div>
        <div class="text-muted" style="font-size: 11px;">
          ${escapeHtml(unit.type?.displayName ?? 'Подразделение')}
          · уровень ${unit.level}
        </div>
        ${companyLine}
        <div class="mt-1">
          <span class="badge text-bg-primary" style="font-size: 10px;">
            ${escapeHtml(role.displayName)}
          </span>
          <span class="text-muted" style="font-size: 10px; margin-left: 4px;">
            с ${formatDate(item.joinedAt)}
          </span>
        </div>
      </div>
    </a>
  `;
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

function bindAvatarForm() {
  const uploadBtn = document.getElementById('avatar-upload-btn');
  const deleteBtn = document.getElementById('avatar-delete-btn');
  const fileInput = document.getElementById('avatar-input');
  const progress = document.getElementById('avatar-progress');

  if (uploadBtn && fileInput) {
    uploadBtn.addEventListener('click', () => fileInput.click());

    fileInput.addEventListener('change', async () => {
      if (!fileInput.files.length) return;

      const file = fileInput.files[0];

      // Клиентская валидация
      if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
        toast('Разрешены JPG, PNG, WebP', 'error');
        fileInput.value = '';
        return;
      }
      if (file.size > 2 * 1024 * 1024) {
        toast('Файл больше 2 МБ', 'error');
        fileInput.value = '';
        return;
      }

      progress?.classList.remove('d-none');
      uploadBtn.disabled = true;

      try {
        const formData = new FormData();
        formData.append('file', file);

        const { apiFetch } = await import('../lib/api.js');
        const res = await apiFetch('/users/me/avatar', {
          method: 'POST',
          body: formData,
        });

        if (!res.ok) {
          const text = await res.text();
          let msg = 'Не удалось загрузить аватар';
          try {
            msg = JSON.parse(text).message || msg;
          } catch {}
          throw new Error(msg);
        }

        const data = await res.json();

        // Обновляем текущего пользователя
        const current = getCurrentUser();
        if (current) {
          setCurrentUser({
            ...current,
            avatarSmall: data.avatarSmall,
            avatarLarge: data.avatarLarge,
          });
        }

        toast('Аватар загружен', 'success');
        // Перезагружаем страницу, чтобы обновить все аватары (херед, чат)
        window.location.reload();
      } catch (e) {
        toast(e.message || 'Не удалось загрузить', 'error');
      } finally {
        progress?.classList.add('d-none');
        uploadBtn.disabled = false;
        fileInput.value = '';
      }
    });
  }

  if (deleteBtn) {
    deleteBtn.addEventListener('click', async () => {
      const ok = await confirmDialog({
        title: 'Удаление аватара',
        message: 'Удалить аватар? Вместо него будет показана заглушка с инициалами.',
        confirmText: 'Удалить',
        variant: 'danger',
      });
      if (!ok) return;

      try {
        await apiDelete('/users/me/avatar');

        const current = getCurrentUser();
        if (current) {
          setCurrentUser({
            ...current,
            avatarSmall: null,
            avatarLarge: null,
          });
        }

        toast('Аватар удалён', 'success');
        window.location.reload();
      } catch (e) {
        toast(e.message || 'Не удалось удалить', 'error');
      }
    });
  }
}
