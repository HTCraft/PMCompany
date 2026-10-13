import { apiGet } from '../lib/api.js';
import { renderPublicNav } from '../lib/public-nav.js';
import { renderSidebar } from '../lib/layout.js';
import { getCurrentUser } from '../lib/auth.js';
import { escapeHtml } from '../lib/format.js';

(async function init() {
  await renderPublicNav({
    active: 'forum',
    withSidebarToggle: true,
    withAppHeader: true,
  });

  const sidebarBox = document.getElementById('main-sidebar');
  if (sidebarBox) {
    sidebarBox.outerHTML = renderSidebar('forum', getCurrentUser());
  }

  await loadCategories();

  await renderFooter();
})();

// дальше — без изменений: loadCategories, renderCategoryRow, escapeHtml
async function loadCategories() {
  const container = document.getElementById('categories-container');

  try {
    const categories = await apiGet('/forum/categories');

    if (!categories.length) {
      container.innerHTML = `
        <div class="alert alert-info">
          Категории форума ещё не созданы.
        </div>
      `;
      return;
    }

    container.innerHTML = `
      <div class="list-group list-group-flush shadow-sm rounded">
        ${categories.map(renderCategoryRow).join('')}
      </div>
    `;
  } catch (e) {
    container.innerHTML = `
      <div class="alert alert-danger">${escapeHtml(e.message)}</div>
    `;
  }
}

function renderCategoryRow(category) {
  const topicsCount = category._count?.topics ?? 0;

  return `
    <a href="/forum-category.html?slug=${encodeURIComponent(category.slug)}"
       class="list-group-item list-group-item-action d-flex align-items-center py-3">
      <div class="me-3 text-primary fs-3">
        <i class="bi bi-chat-square-text"></i>
      </div>
      <div class="flex-grow-1">
        <h5 class="mb-1">${escapeHtml(category.title)}</h5>
        ${
          category.description
            ? `<p class="mb-0 text-muted small">${escapeHtml(category.description)}</p>`
            : ''
        }
      </div>
      <div class="text-muted small text-end ms-3">
        <div><strong>${topicsCount}</strong> тем</div>
      </div>
    </a>
  `;
}


