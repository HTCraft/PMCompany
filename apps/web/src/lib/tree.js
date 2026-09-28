/**
 * Утилиты для работы с деревьями (оргструктура, категории и т.д.)
 */

/**
 * Строит дерево из плоского списка узлов.
 * Каждый узел должен иметь id и parentId.
 *
 * @param {Array} items — плоский список
 * @param {string|null} rootId — id корневого узла (если null — ищем узлы с parentId = null)
 * @returns {Object|null} — корневой узел с вложенными children
 */
export function buildTree(items, rootId = null) {
  const map = new Map();
  for (const item of items) {
    map.set(item.id, { ...item, children: [] });
  }

  let root = null;
  for (const item of items) {
    const node = map.get(item.id);
    if (rootId !== null && item.id === rootId) {
      root = node;
    } else if (item.parentId === null) {
      if (rootId === null) root = node;
    } else if (item.parentId && map.has(item.parentId)) {
      map.get(item.parentId).children.push(node);
    }
  }

  return root;
}

/**
 * Возвращает все узлы дерева в плоском виде (обход в глубину).
 */
export function flattenTree(root) {
  const result = [];
  function visit(node) {
    if (!node) return;
    result.push(node);
    for (const child of node.children || []) {
      visit(child);
    }
  }
  visit(root);
  return result;
}

/**
 * Ищет узел по id в дереве.
 */
export function findNode(root, id) {
  if (!root) return null;
  if (root.id === id) return root;
  for (const child of root.children || []) {
    const found = findNode(child, id);
    if (found) return found;
  }
  return null;
}

/**
 * Возвращает путь от корня к узлу (для breadcrumbs).
 */
export function findPath(root, id) {
  if (!root) return [];
  if (root.id === id) return [root];

  for (const child of root.children || []) {
    const path = findPath(child, id);
    if (path.length) {
      return [root, ...path];
    }
  }
  return [];
}

/**
 * Фильтрует дерево по предикату.
 * Возвращает копию дерева, в которой оставлены только узлы,
 * удовлетворяющие предикату, и их родители (даже если родители не прошли фильтр).
 *
 * Это стандартное поведение для поиска по дереву: если найден дочерний узел,
 * его родители остаются для контекста.
 *
 * @param {Object} root — корневой узел
 * @param {Function} predicate — (node) => boolean
 * @returns {Object|null} — новое дерево или null, если ничего не найдено
 */
export function filterTree(root, predicate) {
  if (!root) return null;

  // Рекурсивно фильтруем потомков
  const filteredChildren = (root.children || [])
    .map((child) => filterTree(child, predicate))
    .filter((child) => child !== null);

  // Если узел сам прошёл фильтр — оставляем его целиком (все дети)
  // или только отфильтрованных детей, если хотим "сжатое" дерево
  const matches = predicate(root);

  if (matches) {
    // Узел прошёл — оставляем его и отфильтрованных детей
    return { ...root, children: filteredChildren };
  }

  // Узел не прошёл, но есть подходящие дети — оставляем как "мостик"
  if (filteredChildren.length > 0) {
    return { ...root, children: filteredChildren };
  }

  return null;
}

/**
 * Ищет узлы по строке в нескольких полях.
 *
 * @param {Object} root — дерево
 * @param {string} query — поисковый запрос
 * @param {Array<string>} fields — поля для поиска (например, ['displayName', 'name', 'description'])
 * @returns {Object|null} — отфильтрованное дерево
 */
export function searchTree(root, query, fields = ['displayName', 'name']) {
  if (!query || !query.trim()) return root;

  const lowerQuery = query.toLowerCase().trim();

  return filterTree(root, (node) => {
    return fields.some((field) => {
      const value = node[field];
      return value && String(value).toLowerCase().includes(lowerQuery);
    });
  });
}

/**
 * Сортирует дерево рекурсивно по указанному полю.
 *
 * @param {Object} root — дерево
 * @param {Array<string>} sortFields — поля сортировки (например, ['position', 'displayName'])
 * @param {boolean} recursive — сортировать ли детей
 * @returns {Object} — новое дерево
 */
export function sortTree(root, sortFields = ['position', 'displayName'], recursive = true) {
  if (!root) return null;

  const children = recursive
    ? (root.children || []).map((child) => sortTree(child, sortFields, true))
    : root.children || [];

  // Сортируем детей
  const sortedChildren = [...children].sort((a, b) => {
    for (const field of sortFields) {
      const av = a[field];
      const bv = b[field];

      if (av === bv) continue;
      if (av === null || av === undefined) return 1;
      if (bv === null || bv === undefined) return -1;

      if (typeof av === 'string' && typeof bv === 'string') {
        const cmp = av.localeCompare(bv);
        if (cmp !== 0) return cmp;
      } else {
        if (av < bv) return -1;
        if (av > bv) return 1;
      }
    }
    return 0;
  });

  return { ...root, children: sortedChildren };
}

/**
 * Подсчитывает количество узлов в дереве.
 */
export function countTree(root) {
  if (!root) return 0;
  let count = 1;
  for (const child of root.children || []) {
    count += countTree(child);
  }
  return count;
}
