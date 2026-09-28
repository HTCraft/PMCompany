import {
  apiGet,
  apiPost,
  apiPatch,
  apiDelete,
} from '../lib/api.js';
import { requirePermission } from '../lib/guard.js';
import { toast, withLoading } from '../lib/ui.js';
import { renderLayout, escapeHtml } from '../lib/layout.js';
import { initDropdowns } from '../lib/dropdown-init.js';
import { confirmDialog } from '../lib/confirm.js';
import { Modal } from 'bootstrap';
import {
  buildTree,
  findNode,
  findPath,
  searchTree,
  sortTree,
} from '../lib/tree.js';
import { formatUserName } from '../lib/format.js';

// ============================================================
// Состояние
// ============================================================

const state = {
  // Данные
  companies: [],
  currentCompanyId: null,
  tree: null,
  selectedUnitId: null,
  selectedUnit: null,
  unitTypes: [],
  memberRoles: [],
  allUsers: [],
  currentUserPermissions: [],

  // UI
  searchQuery: '',
  showInactive: false,
  expandedIds: new Set(),

  // Модалки
  modals: {
    unit: null,       // создание/редактирование
    move: null,       // перемещение
    member: null,     // добавление сотрудника
  },
  editingUnitId: null,   // null = создание, иначе редактирование
  movingUnitId: null,
  addingMemberUnitId: null,
};

// ============================================================
// Инициализация
// ============================================================

(async function init() {
  try {
    const user = await requirePermission('organizations.view');
    state.currentUserPermissions = user.permissions ?? [];

    renderLayout({
      title: 'Оргструктура',
      activeMenu: 'organizations',
      contentHtml: renderShell(),
    });

    bindToolbar();
    initModals();
    await loadInitialData();
    await loadCompanies();

    // Поддержка ?unit=<uuid> — сразу выбрать узел
    const params = new URLSearchParams(window.location.search);
    const unitId = params.get('unit');
    if (unitId && state.tree) {
      const path = findPath(state.tree, unitId);
      if (path.length > 0) {
        for (const p of path) {
          state.expandedIds.add(p.id);
        }
        await selectUnit(unitId);
      }
    }
  } catch (e) {
    console.error(e);
  }
})();

// ============================================================
// Разметка страницы
// ============================================================

function renderShell() {
  return `
    <div class="row g-3">
      <!-- Левая колонка: дерево -->
      <div class="col-lg-4">
        <div class="card" style="height: calc(100vh - 220px); display: flex; flex-direction: column;">
          <div class="card-header">
            <div class="d-flex justify-content-between align-items-center mb-2">
              <h5 class="card-title mb-0">
                <i class="bi bi-diagram-3 me-2"></i> Компании
              </h5>
              <div class="d-flex gap-1">
                ${
                  hasPermission('organizations.create')
                    ? `
                  <button type="button" class="btn btn-sm btn-primary"
                          id="create-company-btn" title="Новая компания">
                    <i class="bi bi-plus-lg"></i>
                  </button>
                `
                    : ''
                }
                ${
                  hasPermission('organizations.types.manage') ||
                  hasPermission('organizations.roles.manage')
                    ? `
                  <div class="dropdown">
                    <button type="button" class="btn btn-sm btn-outline-secondary"
                            data-bs-toggle="dropdown" data-bs-strategy="fixed">
                      <i class="bi bi-gear"></i>
                    </button>
                    <ul class="dropdown-menu dropdown-menu-end">
                      ${
                        hasPermission('organizations.types.manage')
                          ? `
                        <li>
                          <a class="dropdown-item" href="/admin/organizations-types.html">
                            <i class="bi bi-tags me-2"></i> Типы подразделений
                          </a>
                        </li>
                      `
                          : ''
                      }
                      ${
                        hasPermission('organizations.roles.manage')
                          ? `
                        <li>
                          <a class="dropdown-item" href="/admin/organizations-roles.html">
                            <i class="bi bi-person-badge me-2"></i> Роли в подразделениях
                          </a>
                        </li>
                      `
                          : ''
                      }
                    </ul>
                  </div>
                `
                    : ''
                }
              </div>
            </div>

            <div class="input-group input-group-sm mb-2">
              <span class="input-group-text"><i class="bi bi-search"></i></span>
              <input type="search" class="form-control" id="tree-search"
                     placeholder="Поиск по названию..." />
            </div>

            <div class="form-check form-switch small">
              <input type="checkbox" class="form-check-input" id="show-inactive" />
              <label class="form-check-label text-muted" for="show-inactive">
                Показывать неактивные
              </label>
            </div>
          </div>

          <div class="card-body p-0 flex-grow-1" style="overflow-y: auto;">
            <div id="tree-container">
              <div class="text-center text-muted py-5">
                <div class="spinner-border spinner-border-sm" role="status"></div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Правая колонка: панель узла -->
      <div class="col-lg-8">
        <div id="unit-panel" style="height: calc(100vh - 220px); overflow-y: auto;">
          <div class="card">
            <div class="card-body text-center text-muted py-5">
              <i class="bi bi-diagram-3 fs-1"></i>
              <p class="mt-3 mb-0">Выберите компанию или подразделение</p>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- ============= Модалка: создание/редактирование узла ============= -->
    <div class="modal fade" id="unit-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="unit-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title" id="unit-modal-title">Подразделение</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="unit-displayName" class="form-label">
                  Название <span class="text-danger">*</span>
                </label>
                <input type="text" id="unit-displayName" class="form-control"
                       maxlength="200" required />
              </div>

              <div class="mb-3">
                <label for="unit-name" class="form-label">
                  Имя (латиница) <span class="text-danger">*</span>
                </label>
                <input type="text" id="unit-name" class="form-control"
                       maxlength="100" required
                       pattern="[a-z0-9]+(?:-[a-z0-9]+)*" />
                <div class="form-text">
                  Только строчные латинские буквы, цифры и дефисы.
                  Например: <code>sales-dept</code>.
                </div>
              </div>

              <div class="mb-3">
                <label for="unit-typeId" class="form-label">
                  Тип <span class="text-danger">*</span>
                </label>
                <select id="unit-typeId" class="form-select" required></select>
                <div class="form-text" id="unit-type-hint"></div>
              </div>

              <div class="mb-3">
                <label for="unit-description" class="form-label">Описание</label>
                <textarea id="unit-description" class="form-control"
                          rows="3" maxlength="2000"></textarea>
              </div>

              <div class="row g-3">
                <div class="col-md-6">
                  <label for="unit-position" class="form-label">Позиция</label>
                  <input type="number" id="unit-position" class="form-control"
                         min="0" value="0" />
                  <div class="form-text">Меньше — выше в списке.</div>
                </div>
                <div class="col-md-6">
                  <label class="form-label d-block">Статус</label>
                  <div class="form-check form-switch mt-2">
                    <input type="checkbox" class="form-check-input"
                           id="unit-isActive" checked />
                    <label class="form-check-label" for="unit-isActive">
                      Активно
                    </label>
                  </div>
                </div>
              </div>

              <div id="unit-form-error" class="alert alert-danger d-none mt-3 mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" id="unit-save-btn" class="btn btn-primary">
                Сохранить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- ============= Модалка: перемещение узла ============= -->
    <div class="modal fade" id="move-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="move-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">Переместить подразделение</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <p class="text-muted small">
                Выберите нового родителя. Перемещение возможно только
                внутри одной компании.
              </p>
              <div class="mb-3">
                <label for="move-parentId" class="form-label">
                  Новый родитель
                </label>
                <select id="move-parentId" class="form-select" required></select>
              </div>
              <div id="move-form-error" class="alert alert-danger d-none mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" class="btn btn-primary">
                Переместить
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>

    <!-- ============= Модалка: добавить сотрудника ============= -->
    <div class="modal fade" id="member-modal" tabindex="-1" aria-hidden="true">
      <div class="modal-dialog">
        <div class="modal-content">
          <form id="member-form" novalidate>
            <div class="modal-header">
              <h5 class="modal-title">Добавить сотрудника</h5>
              <button type="button" class="btn-close" data-bs-dismiss="modal"
                      aria-label="Закрыть"></button>
            </div>
            <div class="modal-body">
              <div class="mb-3">
                <label for="member-search" class="form-label">
                  Поиск пользователя
                </label>
                <input type="text" id="member-search" class="form-control"
                       placeholder="Email или имя..." autocomplete="off" />
              </div>

              <div class="mb-3">
                <label for="member-userId" class="form-label">
                  Пользователь <span class="text-danger">*</span>
                </label>
                <select id="member-userId" class="form-select" required></select>
              </div>

              <div class="mb-3">
                <label for="member-roleId" class="form-label">
                  Роль <span class="text-danger">*</span>
                </label>
                <select id="member-roleId" class="form-select" required></select>
              </div>

              <div id="member-form-error" class="alert alert-danger d-none mb-0"></div>
            </div>
            <div class="modal-footer">
              <button type="button" class="btn btn-secondary" data-bs-dismiss="modal">
                Отмена
              </button>
              <button type="submit" class="btn btn-primary">
                Добавить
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
  return state.currentUserPermissions.includes(permission);
}

function bindToolbar() {
  // Поиск
  const searchInput = document.getElementById('tree-search');
  let searchTimer;
  searchInput.addEventListener('input', () => {
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      state.searchQuery = searchInput.value.trim();
      renderTree();
    }, 250);
  });

  // Показывать неактивные
  const showInactive = document.getElementById('show-inactive');
  showInactive.addEventListener('change', () => {
    state.showInactive = showInactive.checked;
    renderTree();
  });

  // Создать компанию
  const createCompanyBtn = document.getElementById('create-company-btn');
  if (createCompanyBtn) {
    createCompanyBtn.addEventListener('click', () => openUnitModal(null, null));
  }

  // Форма создания/редактирования
  const unitForm = document.getElementById('unit-form');
  const unitSaveBtn = document.getElementById('unit-save-btn');
  unitForm.addEventListener(
    'submit',
    withLoading(unitSaveBtn, async (e) => {
      e.preventDefault();
      await onSaveUnit();
    }),
  );

  // Форма перемещения
  const moveForm = document.getElementById('move-form');
  moveForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await onMoveUnit();
  });

  // Форма добавления сотрудника
  const memberForm = document.getElementById('member-form');
  memberForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    await onAddMember();
  });

  // Поиск пользователя в модалке
  const memberSearch = document.getElementById('member-search');
  let memberSearchTimer;
  memberSearch.addEventListener('input', () => {
    clearTimeout(memberSearchTimer);
    memberSearchTimer = setTimeout(() => {
      loadUsersForMemberModal(memberSearch.value.trim());
    }, 300);
  });
}

function initModals() {
  state.modals.unit = new Modal(document.getElementById('unit-modal'));
  state.modals.move = new Modal(document.getElementById('move-modal'));
  state.modals.member = new Modal(document.getElementById('member-modal'));
}

// ============================================================
// Загрузка данных
// ============================================================

async function loadInitialData() {
  try {
    const [types, roles] = await Promise.all([
      apiGet('/organizations/types'),
      apiGet('/organizations/member-roles'),
    ]);
    state.unitTypes = types;
    state.memberRoles = roles;
  } catch (e) {
    console.error('Не удалось загрузить справочники:', e);
  }
}

async function loadCompanies() {
  const container = document.getElementById('tree-container');
  container.innerHTML = `
    <div class="text-center text-muted py-5">
      <div class="spinner-border spinner-border-sm" role="status"></div>
    </div>
  `;

  try {
    state.companies = await apiGet('/organizations/companies');

    if (!state.companies.length) {
      container.innerHTML = `
        <div class="text-center text-muted py-5 px-3">
          <i class="bi bi-inbox fs-3"></i>
          <p class="mt-2 mb-0 small">Компаний пока нет</p>
          ${
            hasPermission('organizations.create')
              ? `
            <button type="button" class="btn btn-sm btn-primary mt-2"
                    onclick="document.getElementById('create-company-btn')?.click()">
              Создать компанию
            </button>
          `
              : ''
          }
        </div>
      `;
      return;
    }

    // Строим дерево. Корней несколько (по одному на каждую компанию),
    // поэтому строим "лес" — массив корневых узлов.
    const allUnits = await Promise.all(
      state.companies.map((c) =>
        apiGet(`/organizations/companies/${c.id}/tree`).catch(() => null),
      ),
    );

    // Фильтруем успешные
    const trees = allUnits.filter((t) => t !== null);

    if (trees.length === 1) {
      state.tree = trees[0];
    } else {
      // Несколько компаний — синтетический корень
      state.tree = {
        id: '__root__',
        displayName: 'Все компании',
        children: trees,
        isSynthetic: true,
      };
    }

    // Автоматически раскрываем все компании первого уровня
    for (const t of trees) {
      state.expandedIds.add(t.id);
    }

    renderTree();

    // Если есть выбранный узел — обновляем панель
    if (state.selectedUnitId) {
      const node = findNode(state.tree, state.selectedUnitId);
      if (node) {
        state.selectedUnit = node;
        renderUnitPanel();
      } else {
        state.selectedUnitId = null;
        state.selectedUnit = null;
        renderUnitPanel();
      }
    }
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger m-3 small">${escapeHtml(e.message)}</div>
    `;
  }
}

// ============================================================
// Рендер дерева
// ============================================================

function renderTree() {
  const container = document.getElementById('tree-container');
  if (!state.tree) {
    container.innerHTML = `
      <div class="text-center text-muted py-5 small">
        Дерево пусто
      </div>
    `;
    return;
  }

  // 1. Копируем дерево
  let tree = JSON.parse(JSON.stringify(state.tree));

  // 2. Фильтр по активности (если выключено — показываем всё)
  if (!state.showInactive) {
    tree = filterActive(tree);
  }

  // 3. Поиск по названию
  if (state.searchQuery) {
    tree = searchTree(tree, state.searchQuery, ['displayName', 'name']);
  }

  // 4. Сортировка
  tree = sortTree(tree, ['position', 'displayName']);

  if (!tree) {
    container.innerHTML = `
      <div class="text-center text-muted py-5 small">
        Ничего не найдено
      </div>
    `;
    return;
  }

  // 5. Рендер
  container.innerHTML = renderTreeNode(tree, 0);
  bindTreeEvents();
}

/**
 * Рекурсивный фильтр: оставляем только активные узлы.
 * Родитель остаётся, если активен сам или активен хотя бы один потомок.
 */
function filterActive(node) {
  if (!node) return null;

  const children = (node.children || [])
    .map((c) => filterActive(c))
    .filter((c) => c !== null);

  const isActive = node.isSynthetic || node.isActive;

  if (isActive) {
    return { ...node, children };
  }
  if (children.length > 0) {
    return { ...node, children };
  }
  return null;
}

function renderTreeNode(node, depth) {
  const hasChildren = node.children && node.children.length > 0;
  const isExpanded = state.expandedIds.has(node.id);
  const isSelected = state.selectedUnitId === node.id;
  const isSynthetic = node.isSynthetic;

  const indent = depth * 16;
  const icon = getIconForUnit(node);

  const badge = !node.isActive && !isSynthetic
    ? '<span class="badge text-bg-secondary ms-1" style="font-size:9px;">скрыт</span>'
    : '';

  const memberCount = node._count?.members ?? 0;
  const countBadge = memberCount > 0
    ? `<span class="badge text-bg-light ms-1" style="font-size:9px;">${memberCount}</span>`
    : '';

  const toggleIcon = hasChildren
    ? `<i class="bi bi-chevron-${isExpanded ? 'down' : 'right'} small"></i>`
    : '<span style="display:inline-block;width:12px;"></span>';

  return `
    <div class="tree-node">
      <div class="d-flex align-items-center py-1 px-2 rounded ${isSelected ? 'bg-body-secondary' : ''}"
           data-node-id="${isSynthetic ? '' : node.id}"
           data-expand-id="${hasChildren ? node.id : ''}"
           style="padding-left: ${indent + 8}px !important; cursor: pointer;"
           title="${escapeHtml(node.displayName)}">
        <span class="me-1 text-muted" style="font-size:11px;">${toggleIcon}</span>
        <i class="bi ${icon} me-2 text-primary" style="font-size:12px;"></i>
        <span class="flex-grow-1 text-truncate small">
          ${escapeHtml(node.displayName)}
          ${badge}
          ${countBadge}
        </span>
      </div>
      ${
        hasChildren && isExpanded
          ? node.children.map((c) => renderTreeNode(c, depth + 1)).join('')
          : ''
      }
    </div>
  `;
}

function getIconForUnit(node) {
  if (node.isSynthetic) return 'bi-diagram-3';
  if (!node.type) return 'bi-folder';
  switch (node.type.name) {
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

function bindTreeEvents() {
  const container = document.getElementById('tree-container');

  // Клик по узлу — выбор
  container.querySelectorAll('[data-node-id]').forEach((el) => {
    const nodeId = el.dataset.nodeId;
    if (!nodeId) return;
    el.addEventListener('click', (e) => {
      // Если кликнули по стрелке — переключаем раскрытие
      const expandIcon = e.target.closest('.text-muted');
      if (expandIcon && el.dataset.expandId) {
        e.stopPropagation();
        toggleExpand(el.dataset.expandId);
        return;
      }
      selectUnit(nodeId);
    });
  });
}

function toggleExpand(nodeId) {
  if (state.expandedIds.has(nodeId)) {
    state.expandedIds.delete(nodeId);
  } else {
    state.expandedIds.add(nodeId);
  }
  renderTree();
}

// ============================================================
// Выбор узла и панель
// ============================================================

async function selectUnit(unitId) {
  state.selectedUnitId = unitId;
  renderTree(); // перерисовать — выделить выбранный

  try {
    state.selectedUnit = await apiGet(`/organizations/units/${unitId}`);
    renderUnitPanel();
  } catch (e) {
    toast(e.message || 'Не удалось загрузить узел', 'error');
  }
}

function renderUnitPanel() {
  const container = document.getElementById('unit-panel');
  const unit = state.selectedUnit;

  if (!unit) {
    container.innerHTML = `
      <div class="card">
        <div class="card-body text-center text-muted py-5">
          <i class="bi bi-diagram-3 fs-1"></i>
          <p class="mt-3 mb-0">Выберите компанию или подразделение</p>
        </div>
      </div>
    `;
    return;
  }

  const canEdit = hasPermission('organizations.update');
  const canCreate = hasPermission('organizations.create');
  const canDelete = hasPermission('organizations.delete');
  const canMove = hasPermission('organizations.move');
  const canManageMembers = hasPermission('organizations.member.manage');

  // Хлебные крошки — из findPath
  const path = findPath(state.tree, unit.id);
  const breadcrumbs = path
    .map((n, i) => {
      const isLast = i === path.length - 1;
      return isLast
        ? `<span class="text-muted">${escapeHtml(n.displayName)}</span>`
        : `<a href="#" data-breadcrumb-id="${n.id}" class="text-decoration-none">${escapeHtml(n.displayName)}</a>`;
    })
    .join(' <i class="bi bi-chevron-right small"></i> ');

  container.innerHTML = `
    <div class="card mb-3">
      <div class="card-header d-flex justify-content-between align-items-center">
        <div class="flex-grow-1 min-width-0">
          <nav class="small text-muted mb-1">${breadcrumbs}</nav>
          <h5 class="mb-0 text-truncate">
            <i class="bi ${getIconForUnit(unit)} me-2 text-primary"></i>
            ${escapeHtml(unit.displayName)}
          </h5>
          <div class="small text-muted">
            <code>${escapeHtml(unit.name)}</code>
            ${unit.type ? `· ${escapeHtml(unit.type.displayName)}` : ''}
            · уровень ${unit.level}
            ${!unit.isActive ? '· <span class="text-warning">неактивно</span>' : ''}
          </div>
        </div>
        <div class="d-flex gap-1 ms-2">
          ${
            canCreate
              ? `
            <button type="button" class="btn btn-sm btn-primary"
                    id="add-child-btn" title="Добавить дочерний узел">
              <i class="bi bi-plus-lg"></i> Дочерний
            </button>
          `
              : ''
          }
          ${
            canEdit
              ? `
            <button type="button" class="btn btn-sm btn-outline-secondary"
                    id="edit-unit-btn" title="Редактировать">
              <i class="bi bi-pencil"></i>
            </button>
          `
              : ''
          }
          ${
            canMove && unit.parentId !== null
              ? `
            <button type="button" class="btn btn-sm btn-outline-secondary"
                    id="move-unit-btn" title="Переместить">
              <i class="bi bi-arrows-move"></i>
            </button>
          `
              : ''
          }
          ${
            canDelete && unit.parentId !== null
              ? `
            <button type="button" class="btn btn-sm btn-outline-danger"
                    id="delete-unit-btn" title="Удалить">
              <i class="bi bi-trash"></i>
            </button>
          `
              : ''
          }
        </div>
      </div>

      ${
        unit.description
          ? `
        <div class="card-body">
          <p class="mb-0" style="white-space: pre-wrap;">${escapeHtml(unit.description)}</p>
        </div>
      `
          : ''
      }
    </div>

    <!-- Сотрудники -->
    <div class="card mb-3">
      <div class="card-header d-flex justify-content-between align-items-center">
        <h6 class="mb-0">
          <i class="bi bi-people me-2"></i> Сотрудники
          <span class="badge text-bg-secondary ms-1">${unit.members?.length ?? 0}</span>
        </h6>
        ${
          canManageMembers
            ? `
          <button type="button" class="btn btn-sm btn-primary" id="add-member-btn">
            <i class="bi bi-person-plus me-1"></i> Добавить
          </button>
        `
            : ''
        }
      </div>
      <div class="card-body p-0" id="members-list">
        ${renderMembers(unit.members ?? [], canManageMembers)}
      </div>
    </div>

    <!-- Дочерние узлы -->
    ${
      unit.children && unit.children.length > 0
        ? `
      <div class="card">
        <div class="card-header">
          <h6 class="mb-0">
            <i class="bi bi-diagram-2 me-2"></i> Дочерние подразделения
            <span class="badge text-bg-secondary ms-1">${unit.children.length}</span>
          </h6>
        </div>
        <div class="list-group list-group-flush">
          ${unit.children
            .map(
              (c) => `
            <a href="#" class="list-group-item list-group-item-action d-flex align-items-center"
               data-child-id="${c.id}">
              <i class="bi ${getIconForUnit(c)} me-2 text-primary"></i>
              <div class="flex-grow-1 min-width-0">
                <div class="small">${escapeHtml(c.displayName)}</div>
                ${c.type ? `<div class="text-muted" style="font-size:11px;">${escapeHtml(c.type.displayName)}</div>` : ''}
              </div>
              ${
                c._count?.members > 0
                  ? `<span class="badge text-bg-light ms-2">${c._count.members}</span>`
                  : ''
              }
              <i class="bi bi-chevron-right text-muted ms-2 small"></i>
            </a>
          `,
            )
            .join('')}
        </div>
      </div>
    `
        : ''
    }
  `;

  bindUnitPanelEvents();
}

function renderMembers(members, canManage) {
  if (!members.length) {
    return `
      <div class="text-center text-muted py-4 small">
        <i class="bi bi-people fs-3"></i>
        <p class="mt-2 mb-0">Сотрудников пока нет</p>
      </div>
    `;
  }

  return members
    .map((m) => {
      const name = formatUserName(m.user) || m.user.email;
      const initial = name.charAt(0).toUpperCase();
      return `
        <div class="d-flex align-items-center px-3 py-2 border-bottom">
          <div class="badge text-bg-secondary rounded-circle d-flex align-items-center justify-content-center me-2"
               style="width: 32px; height: 32px;">
            ${escapeHtml(initial)}
          </div>
          <div class="flex-grow-1 min-width-0">
            <div class="small text-truncate">${escapeHtml(name)}</div>
            <div class="text-muted" style="font-size: 11px;">
              ${escapeHtml(m.user.email)}
            </div>
          </div>
          <span class="badge text-bg-primary ms-2">${escapeHtml(m.role.displayName)}</span>
          ${
            canManage
              ? `
            <button type="button" class="btn btn-link btn-sm p-0 text-muted ms-2"
                    data-remove-member="${m.userId}" title="Снять с подразделения">
              <i class="bi bi-x-lg"></i>
            </button>
          `
              : ''
          }
        </div>
      `;
    })
    .join('');
}

function bindUnitPanelEvents() {
  const unit = state.selectedUnit;
  if (!unit) return;

  // Хлебные крошки
  document.querySelectorAll('[data-breadcrumb-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      selectUnit(el.dataset.breadcrumbId);
    });
  });

  // Кнопка «Дочерний»
  const addChildBtn = document.getElementById('add-child-btn');
  if (addChildBtn) {
    addChildBtn.addEventListener('click', () => openUnitModal(null, unit.id));
  }

  // Редактировать
  const editBtn = document.getElementById('edit-unit-btn');
  if (editBtn) {
    editBtn.addEventListener('click', () => openUnitModal(unit.id, null));
  }

  // Переместить
  const moveBtn = document.getElementById('move-unit-btn');
  if (moveBtn) {
    moveBtn.addEventListener('click', () => openMoveModal(unit.id));
  }

  // Удалить
  const deleteBtn = document.getElementById('delete-unit-btn');
  if (deleteBtn) {
    deleteBtn.addEventListener('click', () => onDeleteUnit(unit.id));
  }

  // Добавить сотрудника
  const addMemberBtn = document.getElementById('add-member-btn');
  if (addMemberBtn) {
    addMemberBtn.addEventListener('click', () => openMemberModal(unit.id));
  }

  // Снять сотрудника
  document.querySelectorAll('[data-remove-member]').forEach((btn) => {
    btn.addEventListener('click', () => onRemoveMember(btn.dataset.removeMember));
  });

  // Переход к дочернему узлу
  document.querySelectorAll('[data-child-id]').forEach((el) => {
    el.addEventListener('click', (e) => {
      e.preventDefault();
      selectUnit(el.dataset.childId);
    });
  });
}

// ============================================================
// Модалка: создание/редактирование узла
// ============================================================

function openUnitModal(unitId, parentId) {
  state.editingUnitId = unitId;

  const modalEl = document.getElementById('unit-modal');
  const titleEl = document.getElementById('unit-modal-title');
  const nameInput = document.getElementById('unit-name');
  const displayNameInput = document.getElementById('unit-displayName');
  const typeSelect = document.getElementById('unit-typeId');
  const typeHint = document.getElementById('unit-type-hint');
  const descInput = document.getElementById('unit-description');
  const positionInput = document.getElementById('unit-position');
  const activeInput = document.getElementById('unit-isActive');
  const errorBox = document.getElementById('unit-form-error');

  errorBox.classList.add('d-none');

  // Заполняем типы
  typeSelect.innerHTML = state.unitTypes
    .filter((t) => t.isActive)
    .map((t) => {
      const levelHint = t.defaultLevel !== null ? ` (уровень ${t.defaultLevel})` : '';
      return `<option value="${t.id}" data-default-level="${t.defaultLevel ?? ''}">
        ${escapeHtml(t.displayName)}${levelHint}
      </option>`;
    })
    .join('');

  // Обновляем подсказку при смене типа
  typeSelect.onchange = () => {
    const opt = typeSelect.selectedOptions[0];
    const level = opt?.dataset.defaultLevel;
    typeHint.textContent = level !== ''
      ? `Тип обычно используется на уровне ${level}`
      : '';
  };
  typeSelect.onchange();

  if (unitId) {
    // Редактирование
    const unit = state.selectedUnit;
    titleEl.textContent = 'Редактирование подразделения';
    nameInput.value = unit.name;
    nameInput.disabled = false;
    displayNameInput.value = unit.displayName;
    typeSelect.value = unit.typeId;
    typeSelect.disabled = true; // тип не меняется
    descInput.value = unit.description ?? '';
    positionInput.value = unit.position;
    activeInput.checked = unit.isActive;
  } else {
    // Создание
    titleEl.textContent = parentId
      ? 'Новое подразделение'
      : 'Новая компания';
    nameInput.value = '';
    nameInput.disabled = false;
    displayNameInput.value = '';
    typeSelect.disabled = false;
    descInput.value = '';
    positionInput.value = 0;
    activeInput.checked = true;

    // Если создаём корень — выбираем тип "company" по умолчанию
    if (!parentId) {
      const companyType = state.unitTypes.find((t) => t.name === 'company');
      if (companyType) typeSelect.value = companyType.id;
    } else {
      // Дочерний — выбираем следующий тип по уровню
      const parent = state.selectedUnit;
      const nextLevel = (parent?.level ?? 0) + 1;
      const nextType = state.unitTypes.find(
        (t) => t.defaultLevel === nextLevel,
      );
      if (nextType) typeSelect.value = nextType.id;
    }
  }

  state.modals.unit.show();
}

async function onSaveUnit() {
  const errorBox = document.getElementById('unit-form-error');
  errorBox.classList.add('d-none');

  const displayName = document.getElementById('unit-displayName').value.trim();
  const name = document.getElementById('unit-name').value.trim();
  const typeId = document.getElementById('unit-typeId').value;
  const description = document.getElementById('unit-description').value.trim();
  const position = parseInt(document.getElementById('unit-position').value, 10);
  const isActive = document.getElementById('unit-isActive').checked;

  if (!displayName || !name || !typeId) {
    return showModalError(errorBox, 'Заполните название, имя и тип');
  }

  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(name)) {
    return showModalError(errorBox, 'Имя может содержать только строчные латинские буквы, цифры и дефисы');
  }

  try {
    if (state.editingUnitId) {
      // Редактирование
      await apiPatch(`/organizations/units/${state.editingUnitId}`, {
        displayName,
        name,
        description: description || undefined,
        position: isNaN(position) ? 0 : position,
        isActive,
      });
      toast('Подразделение обновлено', 'success');
      state.modals.unit.hide();
      await loadCompanies();
      if (state.selectedUnitId) await selectUnit(state.selectedUnitId);
    } else {
      // Создание
      const parentId = state.selectedUnit?.id ?? null;
      const payload = {
        displayName,
        name,
        typeId,
        description: description || undefined,
        position: isNaN(position) ? 0 : position,
        isActive,
      };
      if (parentId) payload.parentId = parentId;

      const created = await apiPost('/organizations/units', payload);
      toast('Подразделение создано', 'success');
      state.modals.unit.hide();
      await loadCompanies();
      // Выбираем созданный узел
      if (created?.id) await selectUnit(created.id);
    }
  } catch (e) {
    showModalError(errorBox, e.message || 'Не удалось сохранить');
  }
}

function showModalError(box, message) {
  box.textContent = message;
  box.classList.remove('d-none');
}

// ============================================================
// Модалка: перемещение узла
// ============================================================

function openMoveModal(unitId) {
  state.movingUnitId = unitId;

  const unit = state.selectedUnit;
  if (!unit) return;

  const modalEl = document.getElementById('move-modal');
  const select = document.getElementById('move-parentId');
  const errorBox = document.getElementById('move-form-error');
  errorBox.classList.add('d-none');

  // Собираем все узлы той же компании, кроме самого узла и его потомков
  const allNodes = [];
  const collectNodes = (node) => {
    if (!node || node.isSynthetic) return;
    allNodes.push(node);
    for (const child of node.children || []) collectNodes(child);
  };

  // Найти компанию и собрать все её узлы
  const companyNode = findCompanyForUnit(unit.id);
  if (companyNode) collectNodes(companyNode);

  // Исключаем самого себя и потомков
  const excluded = new Set([unit.id]);
  const collectDescendants = (node) => {
    for (const child of node.children || []) {
      excluded.add(child.id);
      collectDescendants(child);
    }
  };
  collectDescendants(unit);

  const available = allNodes.filter((n) => !excluded.has(n.id));

  select.innerHTML = available
    .map(
      (n) =>
        `<option value="${n.id}">${'— '.repeat(n.level)}${escapeHtml(n.displayName)}</option>`,
    )
    .join('');

  state.modals.move.show();
}

function findCompanyForUnit(unitId) {
  // Проходим по дереву, ищем узел, в чьём поддереве находится unitId
  function visit(node) {
    if (!node || node.isSynthetic) return null;
    if (node.id === unitId) return node;
    for (const child of node.children || []) {
      const found = visit(child);
      if (found && node.parentId === null) return node; // это компания
      if (found) return found;
    }
    return null;
  }
  return visit(state.tree);
}

async function onMoveUnit() {
  const errorBox = document.getElementById('move-form-error');
  errorBox.classList.add('d-none');

  const parentId = document.getElementById('move-parentId').value;
  if (!parentId) {
    return showModalError(errorBox, 'Выберите нового родителя');
  }

  try {
    await apiPatch(`/organizations/units/${state.movingUnitId}/move`, {
      parentId,
    });
    toast('Подразделение перемещено', 'success');
    state.modals.move.hide();
    await loadCompanies();
  } catch (e) {
    showModalError(errorBox, e.message || 'Не удалось переместить');
  }
}

// ============================================================
// Модалка: добавление сотрудника
// ============================================================

function openMemberModal(unitId) {
  state.addingMemberUnitId = unitId;

  const modalEl = document.getElementById('member-modal');
  const userSelect = document.getElementById('member-userId');
  const roleSelect = document.getElementById('member-roleId');
  const searchInput = document.getElementById('member-search');
  const errorBox = document.getElementById('member-form-error');

  errorBox.classList.add('d-none');
  searchInput.value = '';
  userSelect.innerHTML = '<option value="">— Введите запрос —</option>';

  roleSelect.innerHTML = state.memberRoles
    .filter((r) => r.isActive)
    .map(
      (r) => `<option value="${r.id}">${escapeHtml(r.displayName)}</option>`,
    )
    .join('');

  // По умолчанию — «Сотрудник»
  const memberRole = state.memberRoles.find((r) => r.name === 'member');
  if (memberRole) roleSelect.value = memberRole.id;

  state.modals.member.show();
  searchInput.focus();
}

async function loadUsersForMemberModal(query) {
  const userSelect = document.getElementById('member-userId');

  if (!query) {
    userSelect.innerHTML = '<option value="">— Введите запрос —</option>';
    return;
  }

  try {
    const data = await apiGet(`/users?search=${encodeURIComponent(query)}&limit=50`);
    const users = data.items ?? [];

    if (!users.length) {
      userSelect.innerHTML = '<option value="">— Никого не найдено —</option>';
      return;
    }

    userSelect.innerHTML = users
      .map(
        (u) =>
          `<option value="${u.id}">${escapeHtml(formatUserName(u))} (${escapeHtml(u.email)})</option>`,
      )
      .join('');
  } catch (e) {
    userSelect.innerHTML = '<option value="">— Ошибка загрузки —</option>';
  }
}

async function onAddMember() {
  const errorBox = document.getElementById('member-form-error');
  errorBox.classList.add('d-none');

  const userId = document.getElementById('member-userId').value;
  const roleId = document.getElementById('member-roleId').value;

  if (!userId || !roleId) {
    return showModalError(errorBox, 'Выберите пользователя и роль');
  }

  try {
    await apiPost(`/organizations/units/${state.addingMemberUnitId}/members`, {
      userId,
      roleId,
    });
    toast('Сотрудник добавлен', 'success');
    state.modals.member.hide();
    // Обновляем панель узла
    if (state.selectedUnitId) await selectUnit(state.selectedUnitId);
  } catch (e) {
    showModalError(errorBox, e.message || 'Не удалось добавить');
  }
}

async function onRemoveMember(userId) {
  const ok = await confirmDialog({
    title: 'Снять сотрудника',
    message: 'Убрать пользователя из этого подразделения?',
    confirmText: 'Убрать',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(
      `/organizations/units/${state.selectedUnitId}/members/${userId}`,
    );
    toast('Сотрудник снят', 'success');
    await selectUnit(state.selectedUnitId);
  } catch (e) {
    toast(e.message || 'Не удалось снять', 'error');
  }
}

// ============================================================
// Удаление узла
// ============================================================

async function onDeleteUnit(unitId) {
  const unit = state.selectedUnit;
  if (!unit) return;

  const ok = await confirmDialog({
    title: 'Удаление подразделения',
    message: `Удалить «${unit.displayName}»? Действие необратимо.`,
    confirmText: 'Удалить',
    variant: 'danger',
  });
  if (!ok) return;

  try {
    await apiDelete(`/organizations/units/${unitId}`);
    toast('Подразделение удалено', 'success');
    state.selectedUnitId = null;
    state.selectedUnit = null;
    renderUnitPanel();
    await loadCompanies();
  } catch (e) {
    toast(e.message || 'Не удалось удалить', 'error');
  }
}
