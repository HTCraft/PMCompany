import { apiGet } from '../lib/api.js';
import { renderMarkdown } from '../lib/markdown.js';
import { formatDateTime, formatRelative, formatUserName, escapeHtml} from '../lib/format.js';
import { renderPublicNav } from '../lib/public-nav.js';

(async function init() {
  await renderPublicNav({ active: 'page' });   // или 'forum', 'home'
  const params = new URLSearchParams(window.location.search);
  const slug = params.get('slug');

  if (!slug) {
    showError('Не указан параметр slug в URL');
    return;
  }

  try {
    const page = await apiGet(`/pages/public/${encodeURIComponent(slug)}`);
    renderPage(page);
  } catch (e) {
    if (e.message?.includes('404') || e.message?.includes('не найдена')) {
      showError('Страница не найдена');
    } else {
      showError(e.message || 'Не удалось загрузить страницу');
    }
  }
})();

function renderPage(page) {
  document.title = `${page.metaTitle || page.title} — Меридиан`;

  // Обновляем meta-теги для SEO
  setMeta('description', page.metaDescription || page.excerpt || '');

  const container = document.getElementById('page-container');
  container.innerHTML = `
    <div class="row justify-content-center">
      <div class="col-lg-8">
        <article class="card">
          <div class="card-body">
            <h1 class="mb-4">${escapeHtml(page.title)}</h1>
            <div class="markdown-content">
              ${renderMarkdown(page.content)}
            </div>
          </div>
          ${
            page.publishedAt
              ? `
            <div class="card-footer text-muted small">
              Опубликовано: ${formatDate(page.publishedAt)}
            </div>
          `
              : ''
          }
        </article>
      </div>
    </div>
  `;
}

function showError(message) {
  const container = document.getElementById('page-container');
  container.innerHTML = `
    <div class="row justify-content-center">
      <div class="col-lg-6 text-center py-5">
        <h1 class="display-4 text-muted">404</h1>
        <p class="lead">${escapeHtml(message)}</p>
        <a href="/" class="btn btn-primary">На главную</a>
      </div>
    </div>
  `;
}

function setMeta(name, content) {
  if (!content) return;
  let el = document.querySelector(`meta[name="${name}"]`);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute('name', name);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function formatDate(value) {
  const d = new Date(value);
  return d.toLocaleDateString('ru-RU', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}
