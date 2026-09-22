import { buildHeaderHtml, bindHeaderEvents, restoreSession } from './header.js';

/**
 * Рендерит публичную навигацию в контейнер #main-nav.
 *
 * @param {Object} options
 * @param {string} options.active — 'home' | 'forum' | 'classifieds' | null
 */
export async function renderPublicNav({ active = null } = {}) {
  const container = document.getElementById('main-nav');
  if (!container) return;

  await restoreSession();
  container.innerHTML = buildHeaderHtml({ active });
  await bindHeaderEvents(container);
}
