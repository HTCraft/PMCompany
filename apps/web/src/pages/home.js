import { renderPublicNav } from '../lib/public-nav.js';
import { isAuthenticated, getCurrentUser } from '../lib/auth.js';

(async function init() {
  // Единый navbar
  await renderPublicNav({ active: 'home' });

  // Обновляем блок «Быстрый старт» — он зависит от авторизации
  renderQuickStart();
})();

function renderQuickStart() {
  const box = document.getElementById('quick-start');
  if (!box) return;

  if (isAuthenticated()) {
    const user = getCurrentUser();
    box.innerHTML = `
      <p>Вы вошли как <strong>${escapeHtml(user.email)}</strong>.</p>
      <a href="/profile.html" class="btn btn-primary w-100 mb-2">
        <i class="bi bi-person me-1"></i> Перейти в профиль
      </a>
      <p class="text-muted small mb-0">
        Роли: ${(user.roles ?? []).join(', ') || '—'}
      </p>
    `;
  } else {
    box.innerHTML = `
      <p class="text-muted">Войдите или зарегистрируйтесь, чтобы получить
      доступ к форуму, чату и объявлениям.</p>
      <a href="/login.html" class="btn btn-primary w-100 mb-2">Войти</a>
      <a href="/register.html" class="btn btn-outline-secondary w-100">
        Регистрация
      </a>
    `;
  }
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
