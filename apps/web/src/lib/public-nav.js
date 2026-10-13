import { buildHeaderHtml, bindHeaderEvents, restoreSession } from './header.js';

/**
 * Рендерит публичную навигацию в контейнер #main-nav.
 *
 * @param {Object} options
 * @param {string} options.active — 'home' | 'forum' | 'classifieds' | null
 * @param {boolean} options.withSidebarToggle — показывать гамбургер
 * @param {boolean} options.withAppHeader — стилистика AdminLTE (container-fluid)
 */
export async function renderPublicNav({
  active = null,
  withSidebarToggle = false,
  withAppHeader = false,
} = {}) {
  const container = document.getElementById('main-nav');
  if (!container) return;

  await restoreSession();
  container.innerHTML = buildHeaderHtml({
    active,
    withSidebarToggle,
    withAppHeader,
  });
  await bindHeaderEvents(container);
}
